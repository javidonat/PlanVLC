import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import errorHandler from "./middleware/errorHandler.js";
import AppError from "./services/utils/AppError.js";
import plansRoutes from "./routes/plans.routes.js";
import categoriesRoutes from "./routes/categories.routes.js";
import sessionsRoutes from "./routes/sessions.routes.js";
import venuesRoutes from "./routes/venues.routes.js";
import organizersRoutes from "./routes/organizers.routes.js";
import rolesRoutes from "./routes/roles.routes.js";
import usersRoutes from "./routes/users.routes.js";
import imagesRoutes from "./routes/images.routes.js";
import authRoutes from "./routes/auth.routes.js";
import profilesRoutes from "./routes/profiles.routes.js";
import shopRoutes from "./routes/shop.routes.js";
import commentsRoutes from "./routes/comments.routes.js";
import likesRoutes from "./routes/likes.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import checkoutRoutes from "./routes/checkout.routes.js";
import paymentsRoutes from "./routes/payments.routes.js";
import ordersRoutes from "./routes/orders.routes.js";
import bookingsRoutes from "./routes/bookings.routes.js";

const app = express();

// --- Middlewares globales ---
app.use(helmet());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(cors());              // Permite peticiones desde otros orígenes
app.use(express.json());      // Parsea el body de las peticiones a JSON
app.use(cookieParser());      // Lee las cookies (req.cookies): la sesión va en access_token y refresh_token

// --- Health check (para comprobar que el servidor está vivo) ---
app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

// --- Rutas ---
app.use("/api/auth", authRoutes);
app.use("/api/profiles", profilesRoutes);
// Tienda pública (home y shop del frontend): sin token
app.use("/api/shop", shopRoutes);
// Comentarios de los planes: leer es público; escribir y borrar, con sesión
app.use("/api/comments", commentsRoutes);
app.use("/api/likes", likesRoutes);
app.use("/api/cart", cartRoutes);
// Compra: el carrito se convierte en pedido (checkout) y se consultan los pedidos
app.use("/api/checkout", checkoutRoutes);
app.use("/api/payments", paymentsRoutes); // pago con Stripe
app.use("/api/orders", ordersRoutes);
app.use("/api/bookings", bookingsRoutes);
app.use("/api/plans", plansRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/sessions", sessionsRoutes);
app.use("/api/venues", venuesRoutes);
app.use("/api/organizers", organizersRoutes);
app.use("/api/roles", rolesRoutes);
app.use("/api/users", usersRoutes);
// Solo lectura: opciones para el formulario de planes
app.use("/api/images", imagesRoutes);

// --- Ruta no encontrada (404) ---
app.use((req, _res, next) => {
  next(new AppError(`Ruta no encontrada: ${req.method} ${req.originalUrl}`, 404));
});

// --- Middleware de errores (siempre al final) ---
app.use(errorHandler);

export default app;
