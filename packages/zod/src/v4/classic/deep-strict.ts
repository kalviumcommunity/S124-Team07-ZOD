import type * as core from "../core/index.js";
import { visit } from "../core/visit.js";
import type * as schemas from "./schemas.js";

/** Distributes `.strict()` through every strip-mode object in a schema type, preserving wrappers and explicit unknown-key modes. */
// biome-ignore format: preserve vertical layout for readability.
export type DeepStrict<T extends core.SomeType> =
  T extends schemas.ZodObject<infer Shape, infer Config>
    ? schemas.ZodObject<
        { -readonly [K in keyof Shape]: DeepStrict<Shape[K]> },
        string extends keyof Config["out"]
          ? Config extends core.$catchall<infer C>
            ? C extends core.SomeType
              ? core.$catchall<DeepStrict<C>>
              : Config
            : Config
          : core.$strict
      >
  // Must precede ZodUnion; preserves discriminator since strictness does not alter option shapes.
  : T extends schemas.ZodDiscriminatedUnion<infer Options, infer Disc>
    ? schemas.ZodDiscriminatedUnion<
        { -readonly [I in keyof Options]: Options[I] extends core.SomeType ? DeepStrict<Options[I]> : Options[I] },
        Disc
      >
  : T extends schemas.ZodUnion<infer Options>
    ? schemas.ZodUnion<
        { -readonly [I in keyof Options]: Options[I] extends core.SomeType ? DeepStrict<Options[I]> : Options[I] }
      >
  : T extends schemas.ZodArray<infer El>
    ? schemas.ZodArray<DeepStrict<El>>
  : T extends schemas.ZodTuple<infer Items, infer Rest>
    ? schemas.ZodTuple<
        { -readonly [K in keyof Items]: Items[K] extends core.SomeType ? DeepStrict<Items[K]> : Items[K] },
        Rest extends core.SomeType ? DeepStrict<Rest> : Rest
      >
  : T extends schemas.ZodIntersection<infer A, infer B>
    ? schemas.ZodIntersection<DeepStrict<A>, DeepStrict<B>>
  : T extends schemas.ZodRecord<infer K, infer V>
    ? schemas.ZodRecord<K, DeepStrict<V>>
  : T extends schemas.ZodMap<infer K, infer V>
    ? schemas.ZodMap<K, DeepStrict<V>>
  : T extends schemas.ZodSet<infer El>
    ? schemas.ZodSet<DeepStrict<El>>
  : T extends schemas.ZodOptional<infer Inner>
    ? schemas.ZodOptional<DeepStrict<Inner>>
  : T extends schemas.ZodNullable<infer Inner>
    ? schemas.ZodNullable<DeepStrict<Inner>>
  : T extends schemas.ZodDefault<infer Inner>
    ? schemas.ZodDefault<DeepStrict<Inner>>
  : T extends schemas.ZodPrefault<infer Inner>
    ? schemas.ZodPrefault<DeepStrict<Inner>>
  : T extends schemas.ZodNonOptional<infer Inner>
    ? schemas.ZodNonOptional<DeepStrict<Inner>>
  : T extends schemas.ZodCatch<infer Inner>
    ? schemas.ZodCatch<DeepStrict<Inner>>
  : T extends schemas.ZodReadonly<infer Inner>
    ? schemas.ZodReadonly<DeepStrict<Inner>>
  : T extends schemas.ZodSuccess<infer Inner>
    ? schemas.ZodSuccess<DeepStrict<Inner>>
  : T extends schemas.ZodPromise<infer Inner>
    ? schemas.ZodPromise<DeepStrict<Inner>>
  // Must precede ZodPipe, which both extend structurally, or the subtype is lost.
  : T extends schemas.ZodCodec<infer A, infer B>
    ? schemas.ZodCodec<DeepStrict<A>, DeepStrict<B>>
  : T extends schemas.ZodPreprocess<infer B>
    ? schemas.ZodPreprocess<DeepStrict<B>>
  : T extends schemas.ZodPipe<infer A, infer B>
    ? schemas.ZodPipe<DeepStrict<A>, DeepStrict<B>>
  : T extends schemas.ZodLazy<infer Inner>
    ? schemas.ZodLazy<DeepStrict<Inner>>
  : T;

/** Returns a copy of the schema with every strip-mode object made strict, preserving explicit `looseObject` / `.catchall()`. */
export function deepStrict<T extends core.SomeType>(schema: T): DeepStrict<T> {
  return visit(schema, {
    object: (s) => {
      const def = s._zod.def as core.$ZodObjectDef;
      return def.catchall === undefined ? (s as schemas.ZodObject).strict() : s;
    },
  }) as unknown as DeepStrict<T>;
}
