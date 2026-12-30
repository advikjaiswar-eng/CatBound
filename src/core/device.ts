/** A phone or tablet, judged by its main way of pointing. A laptop with a touch screen is still a laptop until it is touched. */
export const PHONE = typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
