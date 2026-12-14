/**
 * NativeScript's runtime subclassing, so published JavaScript needs no NativeClass transform.
 * Call it on the native class itself: a compiled build reads `NSObject.extend(...)` as a subclass.
 */
export type NativeSubclassing = typeof NSObject & {
  extend(
    methods: object,
    options: { protocols: unknown[]; name: string },
  ): typeof NSObject
}
