import { tr } from "@/i18n/config";
import { airportFrom, carRoutes, places, quoteRoutes, routeTitle } from "./cars";

// Dải ảnh đội xe trang Thuê xe: ảnh xe thật của khách (Drive "Thuê Xe"), chọn tấm nét nhất, đã phóng & làm nét
// lên Cloudinary. Dùng chung cho trang Thuê xe và bản xem trước trong CMS (Giao diện trang → Thuê xe).
const CDN = "https://res.cloudinary.com/zkvwftc9/image/upload/";
export const fleetPhotos = () => ({
  exterior: [
    "v1797252806/vietlook/cars/c-62c9e4758ccb9fd6aecc00981a0ccae8.webp",
    "v1797252808/vietlook/cars/c-9bc7ad9a16dbd07cd34a4b7abf247f9d.webp",
    "v1797252809/vietlook/cars/c-e7038a8df462c691da3d96a14d9114ef.webp",
    "v1797252811/vietlook/cars/c-e44374d446875af3668a83ca4e2bb2c7.webp",
    "v1797252812/vietlook/cars/c-2ae51cfc42e6ae4bf9921687d6613d7e.webp",
    "v1797252814/vietlook/cars/c-7ee9b04c958b674023044af9a3e46212.webp",
    "v1797252815/vietlook/cars/c-13db2937b9c34ddb39bf4ce93948bb57.webp",
    "v1797252816/vietlook/cars/c-a0af64d5ba473bf4971e1025d37076ba.webp",
    "v1797252817/vietlook/cars/c-541be1445ab15d0aa70e44c696ed17ec.webp",
    "v1797252818/vietlook/cars/c-c9e35f51d9f00af53e2b393b67ae06fc.webp",
    "v1797252819/vietlook/cars/c-855b0c396f1d08863d811e3df9e10780.webp",
    "v1797252820/vietlook/cars/c-59d48fcef97f5b08abc3cfc4758b5706.webp",
    "v1797252821/vietlook/cars/c-d24b161989979a1b56ff95243f7c4222.webp",
    "v1797252822/vietlook/cars/c-a18ada10745e6c4841e1fdd8c379d5d8.webp",
    "v1797252823/vietlook/cars/c-8adf89960a2ce3272085f34c8986ce97.webp",
    "v1797252824/vietlook/cars/c-b1ec93dba46724a33b222c39ba02983f.webp",
    "v1797252824/vietlook/cars/c-69e49689967ba5f358b1f5b5c8ff4061.webp",
    "v1797252825/vietlook/cars/c-7e436fb2a771891d381d75f37ec99963.webp",
  ].map((n) => CDN + n),
  interior: [
    "v1797252826/vietlook/cars/c-b746225605b37fa6abd75cef9c56d6a6.webp",
    "v1797252827/vietlook/cars/c-ffb7d5757556aaf3ad7f06ccb5df6532.webp",
    "v1797252828/vietlook/cars/c-4cef5e39bb163ff7230c9b1046cb51bb.webp",
    "v1797252828/vietlook/cars/c-c518908c58b8cbfa7a8126e53c5a84ab.webp",
    "v1797252829/vietlook/cars/c-7bcdaa29ccfe346fc5551a0cd61343ca.webp",
    "v1797252830/vietlook/cars/c-628ab4081f075ba5039c4960a6c0c228.webp",
    "v1797252830/vietlook/cars/c-6445b8b5e145c342c0b92ba71f6e95c0.webp",
    "v1797252831/vietlook/cars/c-eda0caf892165882aa29182141ba9103.webp",
  ].map((n) => CDN + n),
});

/** Dữ liệu các khối tự động trang Thuê xe (đội xe, tuyến & giá, form báo giá) từ hạng xe + khu vực trong CMS */
export function carPageData({ fleet, carAreas }, lang) {
  const fleetData = fleet.map((f) => ({
    ...f,
    name: { label: tr(f.name, lang) },
    tagline: tr(f.tagline, lang),
    description: tr(f.description, lang),
    ideal: tr(f.ideal, lang),
    from: airportFrom(f.priceKey),
  }));
  const areas = carAreas.map((a) => ({ key: a.key, name: tr(a.name, lang), airport: a.airport }));
  const routes = carRoutes.map((r) => ({
    ...r,
    ...quoteRoutes.find((q) => q.slug === r.slug),
    label: routeTitle(r.title, lang),
  }));
  const classes = fleet
    .filter((f) => f.priceKey)
    .map((f) => ({ key: f.priceKey, vehicle: f.key, label: tr(f.name, lang).split(" – ")[0] }));
  const vehicles = fleet.map((f) => ({
    key: f.key,
    name: tr(f.name, lang),
    seats: f.seats,
    pax: f.pax,
    luggage: f.luggage,
    priceKey: f.priceKey,
    image: f.images[0],
  }));
  const placeList = Object.entries(places).map(([key, v]) => ({
    key,
    group: v.group,
    name: tr(v.name, lang),
  }));
  return { fleetData, areas, routes, classes, vehicles, placeList };
}
