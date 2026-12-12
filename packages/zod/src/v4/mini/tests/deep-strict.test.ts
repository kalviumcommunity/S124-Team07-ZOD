import { describe, expect, expectTypeOf, test } from "vitest";
import * as z from "zod/mini";

describe("mini deepStrict", () => {
  test("makes nested objects strict", () => {
    const schema = z.object({
      user: z.object({ name: z.string() }),
      tags: z.array(z.object({ label: z.string() })),
    });
    const strict = z.deepStrict(schema);

    expect(strict.parse({ user: { name: "Ann" }, tags: [{ label: "ts" }] })).toEqual({
      user: { name: "Ann" },
      tags: [{ label: "ts" }],
    });
    expect(() => strict.parse({ user: { name: "Ann", age: 30 }, tags: [] })).toThrow();
    expect(() => strict.parse({ user: { name: "Ann" }, tags: [{ label: "ts", extra: 1 }] })).toThrow();
    expect(() => strict.parse({ user: { name: "Ann" }, tags: [], extra: 1 })).toThrow();
  });

  test("preserves looseObject and lazy recursion", () => {
    const loose = z.deepStrict(
      z.object({
        strictChild: z.object({ a: z.string() }),
        looseChild: z.looseObject({ b: z.number() }),
      })
    );
    expect(loose.parse({ strictChild: { a: "x" }, looseChild: { b: 1, extra: true } })).toEqual({
      strictChild: { a: "x" },
      looseChild: { b: 1, extra: true },
    });
    expect(() => loose.parse({ strictChild: { a: "x", extra: 1 }, looseChild: { b: 1 } })).toThrow();

    expectTypeOf<z.infer<typeof loose>>().toEqualTypeOf<{
      strictChild: { a: string };
      looseChild: { b: number; [x: string]: unknown };
    }>();

    interface Node {
      id: number;
      child?: Node | undefined;
    }
    const Node: z.ZodMiniType<Node> = z.lazy(() =>
      z.object({
        id: z.number(),
        child: z.optional(Node),
      })
    );
    const strictNode = z.deepStrict(Node);
    expect(strictNode.parse({ id: 1, child: { id: 2 } })).toEqual({ id: 1, child: { id: 2 } });
    expect(() => strictNode.parse({ id: 1, child: { id: 2, extra: 1 } })).toThrow();
  });
});
