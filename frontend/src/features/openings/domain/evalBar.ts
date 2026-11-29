import { winChance, type Evaluation } from './diagnosis';

/** La barre d'évaluation à côté de l'échiquier, comme sur Lichess et Chess.com. */
export interface EvalBarReading {
  /** La part blanche de la barre, de 0 à 1. */
  white: number;
  /** Le chiffre écrit au bout du camp qui mène, sans signe : sa couleur dit déjà qui mène. */
  label: string;
  /** Le camp qui mène, au bout duquel s'écrit le chiffre ; les Blancs à égalité, comme sur Chess.com. */
  ahead: 'w' | 'b';
}

/**
 * La barre se remplit sur les chances de gain de Lichess, pas sur les centipions : un pion d'avance se voit, cinq
 * ne remplissent pas tout. Un mat la remplit entièrement pour le camp qui mate et s'écrit « #3 » ; une partie matée,
 * « 1-0 » ou « 0-1 ».
 */
export function readEvalBar(evaluation: Evaluation): EvalBarReading {
  const ahead = evaluation.cp >= 0 ? 'w' : 'b';
  if (evaluation.mate !== undefined) {
    const label = evaluation.mate === 0 ? (ahead === 'w' ? '1-0' : '0-1') : `#${Math.abs(evaluation.mate)}`;
    return { white: ahead === 'w' ? 1 : 0, label, ahead };
  }
  // Dix pions et plus perdent leur décimale : « 12.3 » ne tient pas dans la barre d'un téléphone.
  const pawns = Math.abs(evaluation.cp) / 100;
  return { white: winChance(evaluation.cp), label: pawns >= 10 ? String(Math.round(pawns)) : pawns.toFixed(1), ahead };
}
