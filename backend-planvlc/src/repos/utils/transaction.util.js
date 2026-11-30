import mongoose from "mongoose";

// Ejecuta work(session) dentro de una transacción de MongoDB: o se guardan todos sus cambios o ninguno.
// Si work lanza un error (p. ej. un AppError 409), se deshace todo (abort) y el error sigue hacia arriba.
// Si choca con otra transacción que está tocando el mismo documento (WriteConflict, error "transitorio"),
// withTransaction la vuelve a ejecutar entera cuando la otra termina: así las peticiones esperan su turno.
// Necesita MongoDB en replica set (ver README: "MongoDB en replica set")
export const withTransaction = async (work) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};
