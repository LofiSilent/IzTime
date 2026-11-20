// Схватки один на один. Отряд A и отряд B (по идентификаторам из сценария) разбиваются на пары по номеру.
// В паре по очереди: удар (одна из трёх серий саблей) — у другого блок или попадание с отбрасыванием.
// Проигравший после нескольких обменов падает и остаётся лежать. Всё — функция времени истории:
// при перемотке на любой момент схватка показывает верное состояние, без накопленного «прошлого».
//
// В сценарии: melees: [{ t0, t1, a: 'sortie1', b: 'mline1', loser: 'a' | 'b' | 'mix', seed, gap }]

const hash = (...n) => { let h = 2166136261; for (const v of n) { h ^= Math.floor(v * 1000) + 0x9e3779b9; h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; };
const P = 2.3;                                   // длительность одного обмена ударами, с
const SWINGS = [['Sword_Regular_A', 0.46, 'Sword_Regular_A_Rec'], ['Sword_Regular_B', 0.54, 'Sword_Regular_B_Rec'], ['Sword_Regular_A', 0.46, 'Sword_Regular_A_Rec']];
export const HIT_AT = 0.36;                      // когда клинок доходит до цели (с от начала удара)

// Когда погибает каждая сторона пары: номер обмена, в котором удар приходится на проигравшего
function fate(m, pair) {
  const loser = m.loser === 'mix' ? (hash(m.seed, pair, 7) < 0.5 ? 'a' : 'b') : m.loser;
  if (!loser) return { loser: null, k: 1e9 };
  // проигравший защищается в нечётных (если он b) или чётных (если a) обменах; гибнет в 2-м…4-м своём
  // смерть — обязательно внутри схватки: раньше выпадал обмен уже после её конца, и павшего на эти секунды
  // «отпускало» в сценарий — он падал, вставал и падал снова
  const first = loser === 'b' ? 0 : 1, n = 1 + Math.floor(hash(m.seed, pair, 3) * 3);
  const ph = hash(m.seed, pair, 1) * 0.8, maxK = Math.floor((m.t1 - m.t0 - ph - HIT_AT) / P);
  let k = first + 2 * n;
  while (k > maxK && k - 2 >= first) k -= 2;
  return { loser, k };
}

// Состояние стороны side ('a'|'b') пары pair в момент t. Возвращает клип и время внутри клипа (для точной позы),
// а также dead (с какого момента лежит) и hitK (номер обмена, в котором получен удар — для крови).
export function duelState(m, pair, side, t) {
  if (t < m.t0) return null;
  const ph = hash(m.seed, pair, 1) * 0.8;                       // пары не машут синхронно
  const F = fate(m, pair);
  const tDeath = m.t0 + ph + F.k * P + HIT_AT;
  if (F.loser === side && t >= tDeath) return { clip: 'Death01', time: t - tDeath, dead: tDeath };
  if (F.loser && F.loser !== side && t >= tDeath) {
    if (t > m.t1 + 6) return null;
    return { clip: 'Sword_Idle', time: (t - tDeath) % 2, won: true };     // победитель стоит над поверженным
  }
  if (t > m.t1) return null;
  const tt = t - m.t0 - ph; if (tt < 0) return { clip: 'Sword_Idle', time: (t - m.t0) % 2 };
  const k = Math.floor(tt / P), u = tt - k * P;
  const attacker = k % 2 === 0 ? 'a' : 'b';
  if (attacker === side) {
    const [sw, dur, rec] = SWINGS[Math.floor(hash(m.seed, pair, k, 5) * SWINGS.length)];
    if (u < dur) return { clip: sw, time: u };
    if (u < dur + 1.0) return { clip: rec, time: u - dur };
    return { clip: 'Sword_Idle', time: u };
  }
  // защищается: блок или попадание (того, кто обречён, в его «смертельном» обмене бьют наверняка)
  const blocks = hash(m.seed, pair, k, 9) < 0.55 && !(F.loser === side && k === F.k);
  if (blocks) return u > 0.12 && u < 1.37 ? { clip: 'Sword_Block', time: u - 0.12 } : { clip: 'Sword_Idle', time: u };
  if (u > HIT_AT && u < HIT_AT + 0.875) return { clip: 'Hit_Knockback', time: u - HIT_AT, hitK: k };
  return { clip: 'Sword_Idle', time: u };
}

// Все моменты попаданий в паре до момента t (для брызг крови при обычном воспроизведении)
export function hitTimes(m, pair) {
  const ph = hash(m.seed, pair, 1) * 0.8, F = fate(m, pair), out = [];
  for (let k = 0; m.t0 + ph + k * P < m.t1; k++) {
    const def = k % 2 === 0 ? 'b' : 'a';
    const blocks = hash(m.seed, pair, k, 9) < 0.55 && !(F.loser === def && k === F.k);
    if (!blocks) out.push({ t: m.t0 + ph + k * P + HIT_AT, side: def, fatal: F.loser === def && k === F.k });
    if (F.loser && k >= F.k) break;
  }
  return out;
}

// Все обмены пары: когда клинок доходит до цели и чем кончается — блок (звон) или попадание. Для звука.
export function exchangeEvents(m, pair) {
  const ph = hash(m.seed, pair, 1) * 0.8, F = fate(m, pair), out = [];
  for (let k = 0; m.t0 + ph + k * P < m.t1; k++) {
    const def = k % 2 === 0 ? 'b' : 'a';
    const blocks = hash(m.seed, pair, k, 9) < 0.55 && !(F.loser === def && k === F.k);
    out.push({ t: m.t0 + ph + k * P + HIT_AT, side: def, kind: blocks ? 'block' : 'hit', fatal: F.loser === def && k === F.k, swing: m.t0 + ph + k * P + 0.12 });
    if (F.loser && k >= F.k) break;
  }
  return out;
}
