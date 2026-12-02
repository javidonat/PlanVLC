import "dotenv/config";
import app from "./app.js";
import conectarDB from "./config/db.js";
import { startExpirationJob } from "./services/expiration.job.js";

const PORT = process.env.PORT || 3000;

// Primero conectamos a MongoDB, luego arrancamos el servidor
conectarDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 Servidor arrancado en http://localhost:${PORT}`);
    });
    // Reservas sin pagar: a los 15 minutos caducan y se liberan las plazas
    startExpirationJob();
  })
  .catch((err) => {
    console.error("Error al iniciar:", err);
    process.exit(1);
  });
