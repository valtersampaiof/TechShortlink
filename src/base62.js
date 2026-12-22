import { randomInt } from 'node:crypto';

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

// Código curto aleatório (ex.: "k7Qm2x"): não dá para adivinhar o link dos outros contando 1, 2, 3.
// shortcut: não tenta de novo se sortear um código repetido (o índice único recusa e a resposta é 500);
// são 57 bilhões de combinações, então só vale tratar com milhões de links.
export function randomCode(length = 6) {
  let code = '';
  for (let i = 0; i < length; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}
