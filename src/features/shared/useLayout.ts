import { useWindowDimensions } from 'react-native';

import { breakpoints } from '../../ui/theme';

/** `wide`: tablet in orizzontale (menu laterale, master-detail); altrimenti una colonna con barra in basso. */
export function useLayout() {
  const { width } = useWindowDimensions();
  return { width, wide: width >= breakpoints.wide, tablet: width >= breakpoints.tablet };
}
