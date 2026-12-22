import { randomBytes } from 'node:crypto';

import {
  createBackup,
  restoreBackup,
  writeBackup,
  type BackupDeps,
  type CreatedBackup,
} from '../../src/application/backup';
import { makeIdGenerator, type AppContext } from '../../src/application/context';
import {
  addDocument,
  decryptForSharing,
  DocumentDamagedError,
  documentMaintenance,
  purgeDocument,
  readDocumentFile,
  removeDocumentFile,
  restoreDocument,
  trashDocument,
  updateDocument,
  type NewFile,
} from '../../src/application/documents';
import { createPatient, deletePatient } from '../../src/application/patients';
import {
  countDocuments,
  documentEvents,
  documentFiles,
  listDocuments,
} from '../../src/data/repositories/documents';
import { MAX_FILE_BYTES, type DocumentInput } from '../../src/domain/documents';
import { deriveKey, type KdfParams } from '../../src/infra/security/crypto';
import { memoryVault, type MemoryVault } from '../support/memoryVault';
import { createTestDatabase } from '../support/nodeSqlite';

const random = (n: number) => new Uint8Array(randomBytes(n));
const file = (text: string, thumb = true): NewFile => ({
  mimeType: 'image/jpeg',
  bytes: new TextEncoder().encode(text),
  thumb: thumb ? new TextEncoder().encode(`mini ${text}`) : null,
});
const INPUT: DocumentInput & { source: 'file' } = {
  kind: 'report',
  title: 'RMN spalla',
  documentOn: '2027-01-07',
  source: 'file',
};

function setup() {
  let t = Date.parse('2027-01-08T12:00:00Z');
  const ctx: AppContext = {
    db: createTestDatabase().db,
    now: () => new Date(t),
    newId: makeIdGenerator(() => new Date((t += 1)), random),
  };
  const patient = createPatient(ctx, { firstName: 'Mario', lastName: 'Rossi' });
  if (!patient.ok) throw new Error('setup');
  const vault = memoryVault();
  const add = async (input: Partial<typeof INPUT> = {}, files = [file('referto')]) => {
    const r = await addDocument(
      ctx,
      { ...vault, random },
      patient.id,
      { ...INPUT, ...input },
      files,
    );
    if (!r.ok) throw new Error(r.errors.join());
    return r.id;
  };
  return {
    ctx,
    vault,
    deps: { ...vault, random },
    patientId: patient.id,
    add,
    advanceDays: (days: number) => (t += days * 86_400_000),
  };
}

const text = (base64: string) => Buffer.from(base64, 'base64').toString('utf8');

describe('cartella clinica', () => {
  it('salva i file solo cifrati e li rilegge', async () => {
    const { ctx, vault, deps, patientId, add } = setup();
    await add({}, [file('pagina uno'), file('pagina due', false)]);
    const [doc] = listDocuments(ctx.db, patientId);
    expect(doc).toMatchObject({ title: 'RMN spalla', filesCount: 2, totalSizeBytes: 20 });
    expect(doc!.files.map((f) => f.hasThumb)).toEqual([true, false]);
    // Tre file nel vault, con nomi casuali e senza traccia del contenuto.
    expect(vault.files.size).toBe(3);
    for (const [name, bytes] of vault.files) {
      expect(name).toMatch(/^[0-9a-f]{32}\.bin$/);
      expect(Buffer.from(bytes).toString('latin1')).not.toContain('pagina');
    }
    const keys = documentFiles(ctx.db, doc!.id).map((f) => f.contentKey);
    expect(new Set(keys).size).toBe(2);
    const read = await readDocumentFile(ctx, deps, doc!.files[1]!.id, 'content');
    expect(text(read.base64)).toBe('pagina due');
    const thumb = await readDocumentFile(ctx, deps, doc!.files[0]!.id, 'thumb');
    expect(text(thumb.base64)).toBe('mini pagina uno');
    // Un paziente con documenti non si elimina.
    expect(deletePatient(ctx, patientId)).toEqual({ ok: false, reason: 'has_history' });
  });

  it('controlla i dati prima di scrivere e non lascia file se il salvataggio fallisce', async () => {
    const { ctx, vault, deps, patientId } = setup();
    const save = (input: Partial<DocumentInput>, files: NewFile[]) =>
      addDocument(ctx, deps, patientId, { ...INPUT, ...input }, files);
    expect(await save({ kind: null, title: ' ', documentOn: '2027-13-40' }, [])).toEqual({
      ok: false,
      errors: ['kind_required', 'title_required', 'date_invalid', 'files_required'],
    });
    const big = { ...file(''), bytes: new Uint8Array(MAX_FILE_BYTES + 1) };
    expect(await save({}, [big])).toEqual({ ok: false, errors: ['file_too_large'] });
    expect(await save({ planId: 'di-un-altro' }, [file('x')])).toEqual({
      ok: false,
      errors: ['plan_invalid'],
    });
    let writes = 0;
    const storage = {
      ...vault.storage,
      write: async (name: string, bytes: Uint8Array) => {
        if (++writes === 3) throw new Error('disco pieno');
        await vault.storage.write(name, bytes);
      },
    };
    await expect(
      addDocument(ctx, { ...deps, storage }, patientId, INPUT, [file('a'), file('b')]),
    ).rejects.toThrow('disco pieno');
    expect(vault.files.size).toBe(0);
    expect(countDocuments(ctx.db, patientId)).toBe(0);
  });

  it('modifica i dati e toglie una pagina, ma non l’ultima', async () => {
    const { ctx, vault, deps, patientId, add } = setup();
    const id = await add({}, [file('uno'), file('due')]);
    expect(updateDocument(ctx, id, { ...INPUT, kind: 'image', title: 'Lastra' })).toEqual({
      ok: true,
      id,
    });
    const [first, second] = listDocuments(ctx.db, patientId)[0]!.files;
    expect(await removeDocumentFile(ctx, deps, first!.id)).toEqual({ ok: true });
    expect(await removeDocumentFile(ctx, deps, second!.id)).toEqual({
      ok: false,
      reason: 'last_file',
    });
    expect(listDocuments(ctx.db, patientId)[0]).toMatchObject({
      title: 'Lastra',
      kind: 'image',
      filesCount: 1,
      totalSizeBytes: 3,
    });
    expect(vault.files.size).toBe(2);
  });

  it('cestino: recupero entro 30 giorni, poi cancellazione definitiva', async () => {
    const { ctx, vault, deps, patientId, add, advanceDays } = setup();
    const id = await add();
    expect(trashDocument(ctx, id)).toBe(true);
    expect(trashDocument(ctx, id)).toBe(false);
    expect(countDocuments(ctx.db, patientId)).toBe(0);
    expect(listDocuments(ctx.db, patientId, true)).toHaveLength(1);
    expect(restoreDocument(ctx, id)).toBe(true);
    trashDocument(ctx, id);
    advanceDays(29);
    expect(await documentMaintenance(ctx, deps)).toEqual({ purged: 0, orphans: 0 });
    advanceDays(2);
    expect(await documentMaintenance(ctx, deps)).toEqual({ purged: 1, orphans: 0 });
    expect(vault.files.size).toBe(0);
    expect(listDocuments(ctx.db, patientId, true)).toEqual([]);
    expect(documentEvents(ctx.db, patientId).map((e) => e.action)).toEqual([
      'purged',
      'deleted',
      'restored',
      'deleted',
      'added',
    ]);
  });

  it('pulisce gli orfani e segnala i file danneggiati', async () => {
    const { ctx, vault, deps, patientId, add } = setup();
    await add();
    vault.files.set('tmp-interrotto.bin', new Uint8Array(3));
    expect(await documentMaintenance(ctx, deps)).toEqual({ purged: 0, orphans: 1 });
    const fileId = listDocuments(ctx.db, patientId)[0]!.files[0]!.id;
    const row = documentFiles(ctx.db, listDocuments(ctx.db, patientId)[0]!.id)[0]!;
    vault.files.get(row.vaultFile)![0]! ^= 1;
    await expect(readDocumentFile(ctx, deps, fileId, 'content')).rejects.toThrow(
      DocumentDamagedError,
    );
    vault.files.delete(row.vaultFile);
    await expect(decryptForSharing(ctx, deps, fileId)).rejects.toThrow(DocumentDamagedError);
  });
});

describe('backup con i documenti', () => {
  const KDF: KdfParams = { algorithm: 'scrypt', N: 2 ** 10, r: 8, p: 1 };
  const CODE = 'codice-di-prova-1';
  const depsFor = async (vault: MemoryVault): Promise<BackupDeps> => {
    const salt = random(16);
    const key = await deriveKey(CODE, salt, KDF);
    return {
      backupKey: async () => ({ key, salt, kdf: KDF, keyGeneration: 1 }),
      random,
      schemaVersion: 1,
      appVersion: '0.1.0',
      vault,
    };
  };
  const assemble = async (backup: CreatedBackup, vault: MemoryVault) => {
    const parts: Uint8Array[] = [];
    await writeBackup(backup, vault, async (b) => void parts.push(b));
    return new Uint8Array(Buffer.concat(parts));
  };

  it('si ripristina su un altro dispositivo, documenti compresi', async () => {
    const source = setup();
    await source.add({}, [file('pagina uno'), file('pagina due')]);
    await source.add({ title: 'Consenso', kind: 'consent' }, [file('firma', false)]);
    const backup = await createBackup(source.ctx, await depsFor(source.vault));
    expect(backup).toMatchObject({ documents: 2, missingFiles: 0 });
    const bytes = await assemble(backup, source.vault);
    expect(bytes.length).toBe(backup.sizeBytes);

    const target = setup();
    await target.add({ title: 'Da sostituire' });
    const r = await restoreBackup(target.ctx, await depsFor(target.vault), bytes, CODE);
    expect(r.ok).toBe(true);
    // Restano solo i file del backup, identici.
    expect([...target.vault.files.keys()].sort()).toEqual([...source.vault.files.keys()].sort());
    const docs = listDocuments(target.ctx.db, source.patientId);
    expect(docs.map((d) => d.title).sort()).toEqual(['Consenso', 'RMN spalla']);
    const rmn = docs.find((d) => d.title === 'RMN spalla')!;
    const read = await readDocumentFile(target.ctx, target.deps, rmn.files[1]!.id, 'content');
    expect(text(read.base64)).toBe('pagina due');
  });

  it('file incompleto, documento alterato o copia impossibile: tutto resta com’era', async () => {
    const source = setup();
    await source.add();
    const bytes = await assemble(
      await createBackup(source.ctx, await depsFor(source.vault)),
      source.vault,
    );
    const target = setup();
    await target.add({ title: 'Il mio' });
    const before = [...target.vault.files.keys()].sort();
    const deps = await depsFor(target.vault);
    const attempt = (b: Uint8Array, save?: () => Promise<void>) =>
      restoreBackup(target.ctx, deps, b, CODE, save);

    expect(await attempt(bytes.slice(0, -3))).toEqual({ ok: false, code: 'truncated' });
    const altered = bytes.slice();
    // Un byte del documento (l'ultimo file è la miniatura, prima c'è il contenuto).
    altered[altered.length - 45]! ^= 1;
    expect(await attempt(altered)).toEqual({ ok: false, code: 'checksum_mismatch' });
    expect(await attempt(bytes, () => Promise.reject(new Error('disk_full')))).toEqual({
      ok: false,
      code: 'safety_failed',
    });
    expect([...target.vault.files.keys()].sort()).toEqual(before);
    expect(listDocuments(target.ctx.db, target.patientId)[0]!.title).toBe('Il mio');
  });

  it('un file sparito dal vault non impedisce il backup, ma viene contato', async () => {
    const { ctx, vault, add, patientId, deps } = setup();
    const id = await add();
    await add({ title: 'Intero' });
    vault.files.delete(documentFiles(ctx.db, id)[0]!.vaultFile);
    const backup = await createBackup(ctx, await depsFor(vault));
    expect(backup).toMatchObject({ documents: 2, missingFiles: 1 });
    const bytes = await assemble(backup, vault);
    expect((await restoreBackup(ctx, await depsFor(vault), bytes, CODE)).ok).toBe(true);
    const intact = listDocuments(ctx.db, patientId).find((d) => d.title === 'Intero')!;
    expect(text((await readDocumentFile(ctx, deps, intact.files[0]!.id, 'content')).base64)).toBe(
      'referto',
    );
    expect(await purgeDocument(ctx, deps, id)).toBe(true);
  });

  it('rifiuta nomi di file che non sono del vault', async () => {
    const { ctx, vault, add, patientId } = setup();
    await add();
    const deps = await depsFor(vault);
    const row = documentFiles(ctx.db, listDocuments(ctx.db, patientId)[0]!.id)[0]!;
    const evil = '../../backups/x.bin';
    vault.files.set(evil, vault.files.get(row.vaultFile)!);
    ctx.db.transaction((tx) => {
      tx.run(`update document_file set vault_file = '${evil}'`);
    });
    const bytes = await assemble(await createBackup(ctx, deps), vault);
    expect(await restoreBackup(setup().ctx, deps, bytes, CODE)).toEqual({
      ok: false,
      code: 'checksum_mismatch',
    });
  });
});
