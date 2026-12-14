/** Puts back the own property a patch replaced, or removes it when the object had none. */
export function restoreOwnProperty(
  target: object,
  key: string,
  descriptor: PropertyDescriptor | undefined,
) {
  if (descriptor) Object.defineProperty(target, key, descriptor)
  else delete (target as any)[key]
}
