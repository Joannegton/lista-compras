/** Id aleatório. crypto.randomUUID só existe em HTTPS; getRandomValues também vale em HTTP na rede local. */
export function novoId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}
