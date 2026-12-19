// Itens do roteiro de antes desta versão guardavam um emoji (campo "emoji").
// Agora o item guarda um ícone (campo "icon"); para os antigos, o emoji vira o ícone parecido.
// As chaves estão escritas em \u para este arquivo não ter emoji. Nada é apagado dos dados.
const MAP = {
  '\u{1F4CC}': 'map-pin', '\u{1F4CD}': 'map-pin',
  '\u2708': 'plane', '\u{1F6EC}': 'plane-landing', '\u{1F6EB}': 'plane-takeoff', '\u{1F9F3}': 'luggage', '\u{1F4BC}': 'luggage',
  '\u{1F3E0}': 'house', '\u{1F3E1}': 'house', '\u{1F3E8}': 'bed-double', '\u{1F6CF}': 'bed-double', '\u{1F6CC}': 'bed-double',
  '\u2615': 'coffee', '\u{1F96A}': 'sandwich', '\u{1F37D}': 'utensils', '\u{1F374}': 'utensils', '\u{1F355}': 'pizza', '\u{1F950}': 'croissant',
  '\u{1F366}': 'ice-cream-cone', '\u{1F368}': 'ice-cream-cone', '\u{1F37A}': 'beer', '\u{1F37B}': 'beer', '\u{1F377}': 'wine', '\u{1F378}': 'martini', '\u{1F379}': 'martini',
  '\u{1F686}': 'train-front', '\u{1F684}': 'train-front', '\u{1F685}': 'train-front', '\u{1F687}': 'train-front-tunnel', '\u{1F68C}': 'bus', '\u{1F68D}': 'bus',
  '\u{1F695}': 'car-taxi-front', '\u{1F696}': 'car-taxi-front', '\u{1F697}': 'car-taxi-front', '\u{1F6A1}': 'cable-car', '\u26F4': 'ship', '\u{1F6A2}': 'ship',
  '\u{1F6B6}': 'footprints', '\u{1F6B2}': 'bike',
  '\u{1F6CD}': 'shopping-bag', '\u{1F6D2}': 'shopping-cart', '\u{1F381}': 'gift', '\u{1F39F}': 'ticket', '\u{1F3AB}': 'ticket', '\u{1F4F7}': 'camera', '\u{1F4F8}': 'camera',
  '\u{1F3DB}': 'landmark', '\u{1F3F0}': 'castle', '\u26EA': 'church', '\u{1F3AD}': 'drama', '\u{1F3B5}': 'music', '\u{1F3B6}': 'music', '\u{1F3A4}': 'mic-vocal',
  '\u{1F3AC}': 'film', '\u{1F4DA}': 'book-open', '\u{1F4D6}': 'book-open', '\u{1F3C6}': 'trophy', '\u26BD': 'trophy', '\u{1F3DF}': 'trophy',
  '\u{1F384}': 'tree-pine', '\u2744': 'snowflake', '\u{1F305}': 'sunset', '\u{1F307}': 'sunset', '\u{1F319}': 'moon', '\u2600': 'sun', '\u{1F3A1}': 'ferris-wheel',
  '\u2B50': 'star', '\u{1F31F}': 'star', '\u2764': 'heart', '\u2728': 'sparkles', '\u{1F389}': 'party-popper', '\u{1F38A}': 'party-popper',
};

export function legacyIcon(emoji) {
  if (!emoji) return null;
  const k = String(emoji).replace(/[\uFE0E\uFE0F\u200D]/g, '');
  return MAP[k] || MAP[[...k][0]] || 'map-pin';
}

// ícone de um item livre do roteiro: o escolhido, senão o equivalente ao emoji antigo, senão o pino
export const itemIcon = (it) => it.icon || legacyIcon(it.emoji) || 'map-pin';
