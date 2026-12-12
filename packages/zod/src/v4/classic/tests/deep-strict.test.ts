import { describe, expect, expectTypeOf, test } from "vitest";
import * as z from "zod";
import { deepStrict } from "../deep-strict.js";

describe("deepStrict", () => {
  test("makes shallow and nested objects strict", () => {
    const Post = z.strictObject({ author: z.object({ name: z.string() }) });
    const strict = deepStrict(Post);

    expect(strict.parse({ author: { name: "Ann" } })).toEqual({ author: { name: "Ann" } });
    expect(() => strict.parse({ author: { name: "Ann", age: 30 } })).toThrow();
    expect(() => strict.parse({ author: { name: "Ann" }, extra: 1 })).toThrow();

    // Original schema is not mutated
    expect(Post.parse({ author: { name: "Ann", age: 30 } })).toEqual({ author: { name: "Ann" } });
  });

  test("recurses through arrays, tuples, and rest", () => {
    const arrSchema = deepStrict(z.array(z.object({ a: z.string() })));
    expect(arrSchema.parse([{ a: "x" }])).toEqual([{ a: "x" }]);
    expect(() => arrSchema.parse([{ a: "x", extra: 1 }])).toThrow();

    const tupleSchema = deepStrict(
      z.tuple([z.object({ a: z.string() }), z.object({ b: z.number() })], z.object({ c: z.boolean() }))
    );
    expect(tupleSchema.parse([{ a: "x" }, { b: 1 }, { c: true }])).toEqual([{ a: "x" }, { b: 1 }, { c: true }]);
    expect(() => tupleSchema.parse([{ a: "x", extra: 1 }, { b: 1 }])).toThrow();
    expect(() => tupleSchema.parse([{ a: "x" }, { b: 1 }, { c: true, extra: 1 }])).toThrow();
  });

  test("recurses through unions and discriminatedUnions", () => {
    const unionSchema = deepStrict(z.union([z.object({ a: z.string() }), z.object({ b: z.number() })]));
    expect(unionSchema.parse({ a: "x" })).toEqual({ a: "x" });
    expect(() => unionSchema.parse({ a: "x", extra: 1 })).toThrow();

    const du = z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("a"), nested: z.object({ x: z.number() }) }),
      z.object({ kind: z.literal("b"), nested: z.object({ y: z.string() }) }),
    ]);
    const strictDu = deepStrict(du);
    expect(strictDu instanceof z.ZodDiscriminatedUnion).toBe(true);
    expect(strictDu.parse({ kind: "a", nested: { x: 1 } })).toEqual({ kind: "a", nested: { x: 1 } });
    expect(() => strictDu.parse({ kind: "a", nested: { x: 1 }, extra: 1 })).toThrow();
    expect(() => strictDu.parse({ kind: "a", nested: { x: 1, extra: 1 } })).toThrow();
  });

  test("recurses through intersections", () => {
    const schema = z.intersection(
      z.object({ a: z.object({ x: z.string() }) }),
      z.object({ b: z.object({ y: z.number() }) })
    );
    const strict = deepStrict(schema);
    expect(strict.parse({ a: { x: "hi" }, b: { y: 1 } })).toEqual({ a: { x: "hi" }, b: { y: 1 } });
    expect(() => strict.parse({ a: { x: "hi", extra: 1 }, b: { y: 1 } })).toThrow();
  });

  test("recurses through records, maps, and sets", () => {
    const rec = deepStrict(z.record(z.string(), z.object({ a: z.string() })));
    expect(rec.parse({ k: { a: "v" } })).toEqual({ k: { a: "v" } });
    expect(() => rec.parse({ k: { a: "v", extra: 1 } })).toThrow();

    const m = deepStrict(z.map(z.string(), z.object({ a: z.string() })));
    expect(m.parse(new Map([["k", { a: "v" }]]))).toEqual(new Map([["k", { a: "v" }]]));
    expect(() => m.parse(new Map([["k", { a: "v", extra: 1 }]]))).toThrow();

    const s = deepStrict(z.set(z.object({ a: z.string() })));
    expect(s.parse(new Set([{ a: "v" }]))).toEqual(new Set([{ a: "v" }]));
    expect(() => s.parse(new Set([{ a: "v", extra: 1 }]))).toThrow();
  });

  test("recurses through wrappers", () => {
    const schema = deepStrict(
      z.object({
        opt: z.object({ a: z.string() }).optional(),
        nul: z.object({ b: z.number() }).nullable(),
        ro: z.object({ c: z.boolean() }).readonly(),
        def: z.object({ d: z.string() }).default({ d: "ok" }),
      })
    );
    expect(schema.parse({ nul: null, ro: { c: true } })).toEqual({
      nul: null,
      ro: { c: true },
      def: { d: "ok" },
    });
    expect(() => schema.parse({ opt: { a: "x", extra: 1 }, nul: null, ro: { c: true } })).toThrow();
    expect(() => schema.parse({ nul: { b: 1, extra: 1 }, ro: { c: true } })).toThrow();
    expect(() => schema.parse({ nul: null, ro: { c: true, extra: 1 } })).toThrow();
  });

  test("recurses through pipes and codecs", () => {
    const piped = deepStrict(z.object({ a: z.string() }).pipe(z.object({ a: z.string().min(1) })));
    expect(piped.parse({ a: "ok" })).toEqual({ a: "ok" });
    expect(() => piped.parse({ a: "ok", extra: 1 })).toThrow();

    const codec = deepStrict(
      z.codec(z.object({ raw: z.string() }), z.object({ parsed: z.number() }), {
        decode: (v) => ({ parsed: Number(v.raw) }),
        encode: (v) => ({ raw: String(v.parsed) }),
      })
    );
    expect(codec instanceof z.ZodCodec).toBe(true);
    expect(codec.decode({ raw: "42" })).toEqual({ parsed: 42 });
    expect(() => codec.decode({ raw: "42", extra: 1 } as any)).toThrow();
  });

  test("recurses through z.lazy", () => {
    interface Category {
      name: string;
      subcategories?: Category[] | undefined;
    }
    const Category: z.ZodType<Category> = z.lazy(() =>
      z.object({
        name: z.string(),
        subcategories: z.array(Category).optional(),
      })
    );
    const strict = deepStrict(Category);
    expect(strict.parse({ name: "root", subcategories: [{ name: "child" }] })).toEqual({
      name: "root",
      subcategories: [{ name: "child" }],
    });
    expect(() => strict.parse({ name: "root", subcategories: [{ name: "child", extra: 1 }] })).toThrow();
  });

  test("preserves explicit looseObject and catchall", () => {
    const schema = z.object({
      strictChild: z.object({ a: z.string() }),
      looseChild: z.looseObject({ b: z.string() }),
      catchallChild: z.object({ c: z.string() }).catchall(z.object({ n: z.number() })),
    });
    const strict = deepStrict(schema);

    expect(
      strict.parse({
        strictChild: { a: "x" },
        looseChild: { b: "y", extra: 123 },
        catchallChild: { c: "z", extra: { n: 1 } },
      })
    ).toEqual({
      strictChild: { a: "x" },
      looseChild: { b: "y", extra: 123 },
      catchallChild: { c: "z", extra: { n: 1 } },
    });

    expect(() =>
      strict.parse({
        strictChild: { a: "x", extra: 1 },
        looseChild: { b: "y" },
        catchallChild: { c: "z" },
      })
    ).toThrow();

    expect(() =>
      strict.parse({
        strictChild: { a: "x" },
        looseChild: { b: "y" },
        catchallChild: { c: "z", extra: { n: 1, bad: true } },
      })
    ).toThrow();
  });

  test("export is accessible as z.deepStrict and preserves types", () => {
    const schema = z.object({
      a: z.string(),
      nested: z.object({ b: z.number() }),
      loose: z.looseObject({ c: z.boolean() }),
    });
    const strict = z.deepStrict(schema);
    expectTypeOf<z.infer<typeof strict>>().toEqualTypeOf<{
      a: string;
      nested: { b: number };
      loose: { c: boolean; [x: string]: unknown };
    }>();
    expect(() => strict.parse({ a: "x", nested: { b: 1, extra: 2 }, loose: { c: true } })).toThrow();
  });
});
