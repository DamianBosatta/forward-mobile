/** "1 producto" / "3 productos": la cantidad y la palabra en singular o plural (0 va en plural). */
export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
