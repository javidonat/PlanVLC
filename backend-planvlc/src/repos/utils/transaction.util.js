import mongoose from "mongoose";
import AppError from "../../services/utils/AppError.js";

// Transacciones de MongoDB con reintentos. work(session) se ejecuta dentro de una transacción:
// o se guardan todos sus cambios o ninguno. Si work lanza un error (p. ej. un AppError 409), se deshace todo
// (abort) y el error sigue hacia arriba.
//
// Retry strategy: si la transacción choca con otra que está tocando el mismo documento (WriteConflict) o hay
// un corte momentáneo, MongoDB marca el error como "TransientTransactionError": se deshace y se vuelve a
// ejecutar entera. Como mucho MAX_RETRIES reintentos, esperando cada vez el doble (backoff exponencial:
// 100 ms, 200 ms, 400 ms). Si el commit no sabe si se ha guardado ("UnknownTransactionCommitResult"),
// se repite solo el commit. Necesita MongoDB en replica set (ver README: "MongoDB en replica set")
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 100;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const hasLabel = (error, label) => typeof error?.hasErrorLabel === "function" && error.hasErrorLabel(label);

// Commit, repitiéndolo si MongoDB no sabe si se ha guardado
const commit = async (session) => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await session.commitTransaction();
    } catch (error) {
      if (!hasLabel(error, "UnknownTransactionCommitResult") || attempt >= MAX_RETRIES) throw error;
      await wait(BASE_DELAY_MS * 2 ** attempt);
    }
  }
};

export const withTransaction = async (work) => {
  const session = await mongoose.startSession();
  try {
    for (let attempt = 0; ; attempt++) {
      session.startTransaction();
      try {
        const result = await work(session);
        await commit(session);
        return result;
      } catch (error) {
        if (session.inTransaction()) await session.abortTransaction();
        if (!hasLabel(error, "TransientTransactionError")) throw error;
        // Agotados los reintentos: mucha gente a la vez sobre lo mismo → que el cliente lo intente otra vez
        if (attempt >= MAX_RETRIES) throw new AppError("Hay mucha gente comprando a la vez. Vuelve a intentarlo en unos segundos", 409);
        await wait(BASE_DELAY_MS * 2 ** attempt);
      }
    }
  } finally {
    await session.endSession();
  }
};
