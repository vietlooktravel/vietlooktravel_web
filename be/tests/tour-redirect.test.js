import assert from "node:assert/strict";
import { describe, it } from "node:test";
import request from "supertest";
import { createApp } from "../src/app.js";
import { Tour } from "../src/models/tour.model.js";
import {
  articleRepository,
  authorRepository,
  categoryRepository,
  destinationRepository,
  pageRepository,
  themeRepository,
  tourRepository,
} from "../src/repositories/content.repository.js";
import { tourSchema } from "../src/validators/content.validator.js";

const app = createApp();

function stub(obj, name, fn) {
  const had = Object.prototype.hasOwnProperty.call(obj, name);
  const prev = obj[name];
  obj[name] = fn;
  return () => (had ? (obj[name] = prev) : delete obj[name]);
}

const base = (extra = {}) => ({
  slug: "ha-long-2-ngay",
  content: { en: { title: "T" } },
  ...extra,
});

describe("tour ẩn → chuyển khách về trang chủ (redirectTo)", () => {
  it("validator: mặc định rỗng, nhận '/' và '', chặn địa chỉ khác (không chuyển ra web lạ)", () => {
    assert.equal(tourSchema.parse(base()).redirectTo, "");
    assert.equal(tourSchema.parse(base({ redirectTo: "/" })).redirectTo, "/");
    assert.equal(tourSchema.parse(base({ redirectTo: "" })).redirectTo, "");
    for (const bad of ["https://evil.example", "//evil.example", "/tours/x", 1]) {
      assert.equal(tourSchema.safeParse(base({ redirectTo: bad })).success, false, String(bad));
    }
  });

  it("model: mặc định rỗng, chỉ nhận '' hoặc '/'", async () => {
    assert.equal(new Tour({ slug: "x" }).redirectTo, "");
    assert.deepEqual(Tour.schema.path("redirectTo").enumValues, ["", "/"]);
    await assert.rejects(
      new Tour({ slug: "x", redirectTo: "https://evil.example" }).validate(["redirectTo"]),
    );
  });

  it("GET /public/slugs: trả tourRedirects = tour ẩn có chọn chuyển về trang chủ (kèm slug cũ)", async () => {
    let filter;
    const restores = [
      stub(tourRepository, "listActive", async () => [{ slug: "dang-hien", oldSlugs: [] }]),
      stub(tourRepository, "find", async (f, opts) => {
        filter = { f, opts };
        return [{ slug: "da-an", oldSlugs: ["da-an-cu"], redirectTo: "/" }];
      }),
      ...[
        articleRepository,
        destinationRepository,
        themeRepository,
        categoryRepository,
        authorRepository,
      ].map((r) => stub(r, "listActive", async () => [])),
      stub(pageRepository, "listActive", async () => []),
    ];
    try {
      const res = await request(app).get("/api/v1/public/slugs");
      assert.equal(res.status, 200);
      assert.deepEqual(res.body.data.tours, [{ slug: "dang-hien", old: [] }]);
      assert.deepEqual(res.body.data.tourRedirects, [
        { slug: "da-an", old: ["da-an-cu"], to: "/" },
      ]);
      // chỉ tour ĐANG ẨN + đã chọn chuyển hướng (tour ẩn khác vẫn 404 như cũ)
      assert.deepEqual(filter.f, { isActive: false, redirectTo: "/" });
    } finally {
      restores.forEach((r) => r());
    }
  });
});
