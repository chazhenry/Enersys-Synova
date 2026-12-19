import type {CSSProperties} from 'react';
const paths:Record<string,string>={
  eject:'M4 15 12 5l8 10z M4 19h16', insert:'M12 3v12 M7 10l5 5 5-5 M4 16v4h16v-4',
  bolt:'m13 2-8 12h6l-1 8 9-12h-6z', tools:'m14 6 4-4 4 4-4 4-3-1-9 12-4-4 12-9z',
  battery:'M3 7h17v12H3z M20 11h2v4h-2 M7 13h4 M9 11v4 M14 13h3',
  chip:'M6 6h12v12H6z M9 9h6v6H9z M9 2v4 M15 2v4 M9 18v4 M15 18v4 M2 9h4 M2 15h4 M18 9h4 M18 15h4',
  chart:'M3 3v18h18 M6 15l4-5 4 3 6-8', cube:'m12 2 10 5v10l-10 5-10-5V7z M2 7l10 5 10-5 M12 12v10',
  chat:'M21 4H3v13h5l4 4 4-4h5z M7 9h10 M7 12h6', play:'m8 4 13 8-13 8z', stop:'M5 5h14v14H5z',
  reset:'M3 10a9 9 0 1 1 2 9 M3 3v7h7', eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  panel:'M4 3h16v18H4z M10 3v18 M13 8h4 M13 12h4', grid:'M3 3h18v18H3z M3 9h18 M3 15h18 M9 3v18 M15 3v18',
  warning:'m12 3 10 18H2z M12 9v5 M12 17v1', chevron:'m9 5 7 7-7 7', mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 11a7 7 0 0 0 14 0 M12 18v4 M8 22h8',
  send:'m3 3 18 9-18 9 4-9z M7 12h14', speaker:'M3 9h4l5-5v16l-5-5H3z M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14',
  copy:'M8 8h13v13H8z M16 8V3H3v13h5', check:'m4 12 5 5L20 6', close:'m5 5 14 14 M5 19 19 5',
  plug:'M7 2v5 M17 2v5 M5 7h14v5a7 7 0 0 1-14 0z M12 19v3', logout:'M10 3H3v18h7 M8 12h14 M17 7l5 5-5 5', settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',
};
export function Icon({name,size=18,style}:{name:string;size?:number;style?:CSSProperties}){return <svg width={size} height={size} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]??paths.bolt}/></svg>;}
