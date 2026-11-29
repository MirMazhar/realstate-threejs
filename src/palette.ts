/**
 * Single unified "Estate & Atelier" Quiet Luxury palette for Villa Solenne / Maison Valen.
 * Grounded in deep architectural forest green, warm alabaster/limestone beige, and restrained antique brass.
 */
export const PALETTE = {
  // Primary UI & Editorial Tokens
  forestDeep: '#1B2A23',      // Primary dark anchor — headings, dark feature bands, millwork
  forestMuted: '#2B3D34',     // Secondary dark surface / hover
  sageMuted: '#5C6D63',       // Quiet metadata, subtitles, secondary accents
  alabaster: '#F4F1EC',       // Primary warm paper-like background / card surface
  cashmere: '#E9E3D8',        // Secondary warm neutral backdrop
  travertine: '#D6CEBE',      // Limestone mid-tone, borders, architectural stone
  brass: '#B89558',           // Restrained brushed antique brass accent (5-8% rule)
  brassSoft: 'rgba(184, 149, 88, 0.16)',

  // 3D Architectural Material & Lighting Tokens
  scene: {
    skyBg: '#16211C',         // Subtle moody twilight forest backdrop outside windows
    fogColor: '#1C2A23',
    stoneBase: '#DDD4C3',
    stoneVein: '#C2B59F',
    stoneDark: '#9A8B74',
    plasterBase: '#EAE3D6',
    plasterShadow: '#D5CCB9',
    forestMillwork: '#1D3329',
    walnutBase: '#63462F',
    walnutGrain: '#3F2A1A',
    fabricBeige: '#DFD7C8',
    brassMetal: '#C5A059',
    glassTint: '#DCE8E2',
    glassAttenuation: '#9DB8AA',
    waterDeep: '#0e211c',
    waterShallow: '#1f4239',
    waterReflect: '#d5cbb5',
    coveWarm: '#FFD096',
    fireCore: '#FFF1C7',
    fireMid: '#F59A42',
    fireOuter: '#B8421B',
    hillsideDark: '#16231C',
    cypressDark: '#1F3328',
    moteGold: '#E6C68A',
  },
} as const;

export interface TourRoom {
  id: string;
  indexLabel: string;
  navLabel: string;
  sectionSelector: string;
  targetProgress: number;
  rangeStart: number;
  rangeEnd: number;
  elevationReadout: string;
}

export const TOUR_ROOMS: readonly TourRoom[] = [
  {
    id: 'exterior',
    indexLabel: '01 / EXTERIOR',
    navLabel: 'Exterior',
    sectionSelector: '#tour-exterior',
    targetProgress: 0.0,
    rangeStart: 0.0,
    rangeEnd: 0.14,
    elevationReadout: 'ARRIVAL COURT · +0.0 M',
  },
  {
    id: 'foyer',
    indexLabel: '02 / FOYER GALLERY',
    navLabel: 'Foyer',
    sectionSelector: '#tour-foyer',
    targetProgress: 0.2,
    rangeStart: 0.14,
    rangeEnd: 0.33,
    elevationReadout: 'GALLERY ATRIUM · 5.2 M CEILING',
  },
  {
    id: 'living',
    indexLabel: '03 / LIVING SALON',
    navLabel: 'Living Salon',
    sectionSelector: '#tour-living',
    targetProgress: 0.4,
    rangeStart: 0.33,
    rangeEnd: 0.53,
    elevationReadout: 'GRAND SALON · 118 M²',
  },
  {
    id: 'kitchen',
    indexLabel: '04 / CULINARY ATELIER',
    navLabel: 'Kitchen',
    sectionSelector: '#tour-kitchen',
    targetProgress: 0.6,
    rangeStart: 0.53,
    rangeEnd: 0.72,
    elevationReadout: 'ATELIER & WINE WALL · 64 M²',
  },
  {
    id: 'master',
    indexLabel: '05 / MASTER SANCTUARY',
    navLabel: 'Master Suite',
    sectionSelector: '#tour-master',
    targetProgress: 0.8,
    rangeStart: 0.72,
    rangeEnd: 0.9,
    elevationReadout: 'OCULUS SUITE · 88 M²',
  },
  {
    id: 'inquire',
    indexLabel: '06 / PRIVATE INQUIRY',
    navLabel: 'Inquire',
    sectionSelector: '#tour-inquire',
    targetProgress: 1.0,
    rangeStart: 0.9,
    rangeEnd: 1.01,
    elevationReadout: 'INFINITY TERRACE · €16.8M',
  },
] as const;
