import "dotenv/config";
import mongoose from "mongoose";
import conectarDB from "./config/db.js";
import { Plan, Session, Organizer, Category, Venue, Image, Role, User, Profile, Comment, Like, Cart, CartItem, IdempotencyKey, Order, OrderItem, Payment, Booking, RefreshToken, RevokedToken } from "./models/index.js";
import { generateSlug } from "./services/utils/slug.util.js";
import { generateSku } from "./services/utils/sku.js";
import { hashPassword } from "./services/utils/password.js";
import { defaultAvatar } from "./services/utils/avatar.js";

// Seed: deja la base de datos lista con datos de ejemplo.
// Orden: primero lo que no depende de nada (categorías, lugares...) y al final lo que
// referencia a lo anterior (planes y sesiones), porque necesitamos sus _id.

// Las fechas llevan +02:00 (hora de verano de Valencia). Los datos de ejemplo de
// organizadores y horas de fin son inventados: cámbialos por los reales cuando los tengas.

// Imágenes de ejemplo (Unsplash) para las fotos de los planes, categorías, lugares y organizadores.
// Las categorías sin planes de ejemplo reutilizan fotos parecidas: cámbialas desde el panel
const unsplash = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1200&q=80`;

const categoriesData = [
  { name: "Fiesta", group: "nightlife", cover: unsplash("1578736641330-3155e606cd40") },
  { name: "Concierto", group: "nightlife", cover: unsplash("1524368535928-5b5e00ddc76b") },
  { name: "Tardeo", group: "nightlife", cover: unsplash("1698141825633-a34c5f129225") },
  { name: "Festival", group: "nightlife", cover: unsplash("1533174072545-7a4b6ad7a6c3") },
  { name: "Discoteca", group: "nightlife", cover: unsplash("1709131518045-0aa4d3b90e7c") },
  { name: "Discomóvil", group: "nightlife", cover: unsplash("1708449530105-ea7d453a6f89") },
  { name: "Deporte", group: "sports", cover: unsplash("1434648957308-5e6a859697e8") },
  { name: "Motos de agua", group: "activities", cover: unsplash("1666861522569-3a352a533c1e") },
  { name: "Actividades", group: "activities", cover: unsplash("1501386761578-eac5c94b800a") },
  { name: "Espectáculo", group: "other", cover: unsplash("1565035010268-a3816f98589a") },
];

const venuesData = [
  { key: "loco", name: "Sala Loco Club", city: "Valencia", cover: unsplash("1545128485-c400e7702796") },
  { key: "musicoleg", name: "Sala El Musicòleg", city: "Valencia", cover: unsplash("1470229722913-7c0e2dbbafd3") },
  {
    key: "ruzafa",
    name: "Ruzafa",
    city: "Valencia",
    neighborhood: "Ruzafa",
    cover: unsplash("1509824227185-9c5a01ceba0d"),
    location: { type: "Point", coordinates: [-0.3745, 39.4605] }, // aproximadas
  },
  { key: "rototom", name: "Recinto Rototom Sunsplash", city: "Benicàssim", province: "Castellón", cover: unsplash("1459749411175-04bf5292ceea") },
  {
    key: "mestalla",
    name: "Estadio de Mestalla",
    city: "Valencia",
    cover: unsplash("1522778119026-d647f0596c20"),
    location: { type: "Point", coordinates: [-0.3584, 39.4747] }, // aproximadas
  },
];

// Los organizadores de ejemplo ya están verificados (por defecto, uno nuevo empieza en "pending")
const organizersData = [
  { key: "loco", name: "Sala Loco Club", type: "nightclub", status: "verified", logo: unsplash("1709131518045-0aa4d3b90e7c") },
  { key: "musicoleg", name: "Sala El Musicòleg", type: "club", status: "verified", logo: unsplash("1565035010268-a3816f98589a") },
  { key: "tardeosvlc", name: "Tardeos VLC", type: "promoter", status: "verified", contact: { instagram: "@tardeosvlc" }, logo: unsplash("1666861522569-3a352a533c1e") },
  { key: "rototom", name: "Rototom Sunsplash", type: "promoter", status: "verified", logo: unsplash("1540039155733-5bb30b53aa14") },
  { key: "vcf", name: "Valencia CF", type: "club", status: "verified", logo: unsplash("1579952363873-27f3bade9f55") },
];

const rolesData = [
  { name: "admin", description: "Acceso total al panel", permissions: ["plans:read", "plans:write", "users:manage"] },
  { name: "editor", description: "Gestiona planes y sesiones", permissions: ["plans:read", "plans:write"] },
  { name: "organizer", description: "Gestiona los planes de su organización", permissions: ["plans:read", "plans:write"] },
  { name: "user", description: "Usuario registrado", permissions: ["plans:read"] },
];

// Cada plan lleva sus sesiones. category/venue/organizer son las claves de arriba
const plansData = [
  {
    title: "Fiesta universitaria Valencia",
    views: 180, // visitas de ejemplo (orden "más visitados")
    shortDescription: "La fiesta de inicio de curso más grande de Valencia",
    description: "La fiesta del inicio de curso más grande de Valencia. Música electrónica y pop hasta las 6am.",
    category: "Fiesta",
    venue: "loco",
    organizer: "loco",
    minAge: 18,
    tags: ["universitaria", "electrónica", "pop"],
    cover: unsplash("1545128485-c400e7702796"),
    gallery: [unsplash("1578736641330-3155e606cd40"), unsplash("1709131518045-0aa4d3b90e7c"), unsplash("1708449530105-ea7d453a6f89")],
    sessions: [
      { start: "2027-10-04T23:00:00+02:00", end: "2027-10-05T06:00:00+02:00", price: 10, capacity: 300 },
    ],
  },
  {
    title: "Concierto Los Planetas",
    views: 95, // visitas de ejemplo (orden "más visitados")
    shortDescription: "Los Planetas presentan su nuevo álbum",
    description: "Los Planetas presentan su nuevo álbum en Valencia. Una noche de indie español imprescindible.",
    category: "Concierto",
    venue: "musicoleg",
    organizer: "musicoleg",
    minAge: 16,
    tags: ["indie", "música en vivo"],
    cover: unsplash("1470229722913-7c0e2dbbafd3"),
    gallery: [unsplash("1524368535928-5b5e00ddc76b"), unsplash("1565035010268-a3816f98589a")],
    sessions: [
      { start: "2027-10-11T21:00:00+02:00", end: "2027-10-12T00:00:00+02:00", price: 20, capacity: 150 },
    ],
  },
  {
    title: "Tardeo Ruzafa",
    views: 420, // visitas de ejemplo (orden "más visitados")
    shortDescription: "Tarde de DJ sets en el corazón de Ruzafa",
    description: "Tarde de DJ sets en el corazón de Ruzafa. Entrada libre hasta las 20h.",
    category: "Tardeo",
    venue: "ruzafa",
    organizer: "tardeosvlc",
    minAge: 18,
    tags: ["tardeo", "dj", "ruzafa"],
    // Plan recurrente: el mismo plan con varias fechas (sin duplicar el plan)
    cover: unsplash("1509824227185-9c5a01ceba0d"),
    gallery: [unsplash("1698141825633-a34c5f129225"), unsplash("1666861522569-3a352a533c1e")],
    sessions: [
      { start: "2027-10-05T17:00:00+02:00", end: "2027-10-05T23:00:00+02:00", price: 0, capacity: null },
      { start: "2027-10-12T17:00:00+02:00", end: "2027-10-12T23:00:00+02:00", price: 0, capacity: null },
    ],
  },
  {
    title: "Festival Rototom Sunsplash",
    views: 310, // visitas de ejemplo (orden "más visitados")
    shortDescription: "El festival de reggae más importante de Europa",
    description: "El festival de reggae más importante de Europa vuelve a Benicàssim con más de 30 artistas.",
    category: "Festival",
    venue: "rototom",
    organizer: "rototom",
    minAge: 0,
    tags: ["reggae", "festival"],
    cover: unsplash("1459749411175-04bf5292ceea"),
    gallery: [unsplash("1533174072545-7a4b6ad7a6c3"), unsplash("1501386761578-eac5c94b800a"), unsplash("1540039155733-5bb30b53aa14")],
    sessions: [
      { start: "2027-08-16T12:00:00+02:00", end: "2027-08-17T02:00:00+02:00", price: 85, capacity: 5000 },
    ],
  },
  {
    title: "Partido Valencia CF vs Villarreal",
    views: 240, // visitas de ejemplo (orden "más visitados")
    shortDescription: "Derby de la Comunitat Valenciana en Mestalla",
    description: "Derby de la Comunitat Valenciana en Mestalla. Vive la emoción del fútbol en directo.",
    category: "Deporte",
    venue: "mestalla",
    organizer: "vcf",
    minAge: 0,
    tags: ["fútbol", "derby"],
    cover: unsplash("1522778119026-d647f0596c20"),
    gallery: [unsplash("1434648957308-5e6a859697e8"), unsplash("1489944440615-453fc2b6a9a9"), unsplash("1579952363873-27f3bade9f55")],
    sessions: [
      { start: "2027-10-19T18:30:00+02:00", end: "2027-10-19T20:30:00+02:00", price: 35, capacity: 800 },
    ],
  },
];

// Mapa { clave: _id } a partir de lo insertado
const mapBy = (docs, keyOf) => Object.fromEntries(docs.map((d) => [keyOf(d), d._id]));

const runSeed = async () => {
  try {
    await conectarDB();

    // Borramos lo que hubiera antes para empezar desde cero (borrado real)
    await Promise.all(
      [Booking, Payment, OrderItem, Order, IdempotencyKey, CartItem, Cart, Session, Comment, Like, Plan, Profile, RefreshToken, RevokedToken, User, Role, Image, Organizer, Venue, Category].map((Model) => Model.deleteMany({}))
    );
    // La colección antigua "eventos" (versión anterior del proyecto) ya no se usa
    try {
      await mongoose.connection.db.dropCollection("eventos");
      console.log("🗑️  Colección antigua 'eventos' eliminada");
    } catch {
      // no existía: no pasa nada
    }
    console.log("🗑️  Colecciones limpiadas");

    // 1) Colecciones independientes
    const categories = await Category.insertMany(
      categoriesData.map(({ cover, ...c }) => ({ ...c, slug: generateSlug(c.name) }))
    );
    const venues = await Venue.insertMany(venuesData.map(({ key, cover, ...v }) => ({ ...v, slug: generateSlug(v.name) })));
    const roles = await Role.insertMany(rolesData);

    // 2) Organizadores y usuario admin
    const organizers = await Organizer.insertMany(
      organizersData.map(({ key, logo, ...o }) => ({ ...o, slug: generateSlug(o.name) }))
    );
    const adminRole = roles.find((r) => r.name === "admin");
    const admin = await User.create({
      name: "Admin PlanVLC",
      email: "admin@planvlc.com",
      passwordHash: await hashPassword("Admin1234"),
      roleId: adminRole._id,
      status: "active",
    });
    // Su perfil (User 1 → 1 Profile), igual que al crear un usuario desde la API
    await Profile.create({ userId: admin._id, avatar: defaultAvatar(admin._id) });

    // 3) Planes (referencian a categorías, lugares y organizadores)
    const categoryId = mapBy(categories, (c) => c.name);
    const venueId = Object.fromEntries(venuesData.map((v, i) => [v.key, venues[i]._id]));
    const organizerId = Object.fromEntries(organizersData.map((o, i) => [o.key, organizers[i]._id]));

    const plans = await Plan.insertMany(
      plansData.map((p) => {
        const starts = p.sessions.map((s) => new Date(s.start));
        return {
          title: p.title,
          slug: generateSlug(p.title),
          shortDescription: p.shortDescription,
          description: p.description,
          categoryIds: [categoryId[p.category]],
          organizerId: organizerId[p.organizer],
          venueId: venueId[p.venue],
          minAge: p.minAge,
          tags: p.tags,
          // datos derivados de las sesiones
          priceFrom: Math.min(...p.sessions.map((s) => s.price)),
          nextSessionAt: new Date(Math.min(...starts)),
          views: p.views,
        };
      })
    );

    // 4) Imágenes: la imagen apunta a su entidad (entityType + entityId).
    // Portadas de categorías y lugares, logos de organizadores y portada + galería de los planes
    const images = await Image.insertMany([
      ...categoriesData.map((c, i) => ({ url: c.cover, alt: c.name, entityType: "category", entityId: categories[i]._id, type: "cover", position: 0 })),
      ...venuesData.map((v, i) => ({ url: v.cover, alt: v.name, entityType: "venue", entityId: venues[i]._id, type: "cover", position: 0 })),
      ...organizersData.map((o, i) => ({ url: o.logo, alt: o.name, entityType: "organizer", entityId: organizers[i]._id, type: "logo", position: 0 })),
      ...plansData.flatMap((p, i) => [
        { url: p.cover, alt: p.title, entityType: "plan", entityId: plans[i]._id, type: "cover", position: 0 },
        ...p.gallery.map((url, position) => ({
          url,
          alt: p.title,
          entityType: "plan",
          entityId: plans[i]._id,
          type: "gallery",
          position,
        })),
      ]),
    ]);

    // 5) Sesiones (referencian al plan)
    const sessionsToInsert = plansData.flatMap((p, i) =>
      p.sessions.map((s) => ({
        planId: plans[i]._id,
        sku: generateSku(plans[i].slug, s.start),
        startDateTime: new Date(s.start),
        endDateTime: new Date(s.end),
        price: s.price,
        capacity: s.capacity,
        stock: s.capacity, // al empezar, todas las plazas están libres (null = sin límite)
      }))
    );
    const sessions = await Session.insertMany(sessionsToInsert);

    console.log("✅ Seed completado:");
    console.log(`   - ${categories.length} categorías`);
    console.log(`   - ${venues.length} lugares`);
    console.log(`   - ${organizers.length} organizadores`);
    console.log(`   - ${images.length} imágenes`);
    console.log(`   - ${roles.length} roles`);
    console.log(`   - 1 usuario (${admin.email} / Admin1234 → cámbiala) y su perfil`);
    console.log(`   - ${plans.length} planes`);
    console.log(`   - ${sessions.length} sesiones`);

    process.exit(0);
  } catch (error) {
    console.error("❌ Error al ejecutar el seed:", error);
    process.exit(1);
  }
};

runSeed();
