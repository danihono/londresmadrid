// Linhas de transporte com as cores oficiais (TfL e Metro de Madrid).
// t = cor do texto no selo; icon = ícone dos meios que não são metrô.
export const LINES = {
  london: [
    { id: 'bakerloo', name: 'Bakerloo', c: '#B36305', t: '#fff' },
    { id: 'central', name: 'Central', c: '#E32017', t: '#fff' },
    { id: 'circle', name: 'Circle', c: '#FFD300', t: '#00205B' },
    { id: 'district', name: 'District', c: '#00782A', t: '#fff' },
    { id: 'hammersmith', name: 'Hammersmith & City', short: 'H&C', c: '#F3A9BB', t: '#00205B' },
    { id: 'jubilee', name: 'Jubilee', c: '#A0A5A9', t: '#00205B' },
    { id: 'metropolitan', name: 'Metropolitan', short: 'Metrop.', c: '#9B0056', t: '#fff' },
    { id: 'northern', name: 'Northern', c: '#000000', t: '#fff' },
    { id: 'piccadilly', name: 'Piccadilly', c: '#003688', t: '#fff' },
    { id: 'victoria', name: 'Victoria', c: '#0098D4', t: '#fff' },
    { id: 'waterloo', name: 'Waterloo & City', short: 'W&C', c: '#95CDBA', t: '#00205B' },
    { id: 'elizabeth', name: 'Elizabeth', c: '#6950A1', t: '#fff' },
    { id: 'dlr', name: 'DLR', c: '#00A4A7', t: '#fff' },
    { id: 'liberty', name: 'Liberty (Overground)', short: 'Liberty', c: '#5D6061', t: '#fff' },
    { id: 'lioness', name: 'Lioness (Overground)', short: 'Lioness', c: '#FAA61A', t: '#00205B' },
    { id: 'mildmay', name: 'Mildmay (Overground)', short: 'Mildmay', c: '#0077AD', t: '#fff' },
    { id: 'suffragette', name: 'Suffragette (Overground)', short: 'Suffragette', c: '#5BB972', t: '#00205B' },
    { id: 'weaver', name: 'Weaver (Overground)', short: 'Weaver', c: '#823A62', t: '#fff' },
    { id: 'windrush', name: 'Windrush (Overground)', short: 'Windrush', c: '#ED1B00', t: '#fff' },
    { id: 'tram', name: 'Tram', c: '#84B817', t: '#00205B' },
    { id: 'cablecar', name: 'IFS Cloud Cable Car', short: 'Cable Car', c: '#DC241F', t: '#fff', icon: 'cable-car' },
    { id: 'boat', name: 'Uber Boat (rio)', short: 'Barco', c: '#00A0E2', t: '#fff', icon: 'ship' },
    { id: 'rail', name: 'Trem (National Rail)', short: 'Trem', c: '#1D3C6E', t: '#fff', icon: 'train-front' },
    { id: 'bus', name: 'Ônibus', c: '#C8102E', t: '#fff', icon: 'bus' },
    { id: 'walk', name: 'A pé', c: '#6B7280', t: '#fff', icon: 'footprints' },
    { id: 'taxi', name: 'Uber/Táxi', c: '#111111', t: '#fff', icon: 'car-taxi-front' },
  ],
  madrid: [
    { id: 'm1', name: 'Linha 1', short: 'L1', c: '#30A3DC', t: '#fff' },
    { id: 'm2', name: 'Linha 2', short: 'L2', c: '#E0292F', t: '#fff' },
    { id: 'm3', name: 'Linha 3', short: 'L3', c: '#FFE114', t: '#1E1B18' },
    { id: 'm4', name: 'Linha 4', short: 'L4', c: '#814109', t: '#fff' },
    { id: 'm5', name: 'Linha 5', short: 'L5', c: '#96BF0D', t: '#1E1B18' },
    { id: 'm6', name: 'Linha 6 (circular)', short: 'L6', c: '#9A9999', t: '#fff' },
    { id: 'm7', name: 'Linha 7', short: 'L7', c: '#FA8B21', t: '#fff' },
    { id: 'm8', name: 'Linha 8', short: 'L8', c: '#E46EAC', t: '#fff' },
    { id: 'm9', name: 'Linha 9', short: 'L9', c: '#9F2A74', t: '#fff' },
    { id: 'm10', name: 'Linha 10', short: 'L10', c: '#00508E', t: '#fff' },
    { id: 'm11', name: 'Linha 11', short: 'L11', c: '#0E7D3A', t: '#fff' },
    { id: 'm12', name: 'Linha 12 (MetroSur)', short: 'L12', c: '#A49A00', t: '#fff' },
    { id: 'ramal', name: 'Ramal Ópera–Príncipe Pío', short: 'R', c: '#FFFFFF', t: '#1E3A8A', border: '#1E3A8A' },
    { id: 'ml', name: 'Metro Ligero', short: 'ML', c: '#3A7CC0', t: '#fff' },
    { id: 'cercanias', name: 'Cercanías Renfe', short: 'Cercanías', c: '#D8001F', t: '#fff', icon: 'train-front' },
    { id: 'bus', name: 'Ônibus (EMT)', short: 'Ônibus', c: '#1B60AB', t: '#fff', icon: 'bus' },
    { id: 'walk', name: 'A pé', c: '#6B7280', t: '#fff', icon: 'footprints' },
    { id: 'taxi', name: 'Uber/Táxi', c: '#111111', t: '#fff', icon: 'car-taxi-front' },
  ],
};

export function line(city, id) {
  return (LINES[city] || []).find((l) => l.id === id) || LINES.london.find((l) => l.id === id) || LINES.madrid.find((l) => l.id === id);
}
export const lineLabel = (l) => l.short || l.name;
