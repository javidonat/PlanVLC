// apiUrl apunta a la API Gateway (4000): reparte /api/ai al servicio de IA y el resto al backend
export const environment = {
  apiUrl: 'http://localhost:4000/api',
  apiTimeoutMs: 10000,
  aiTimeoutMs: 30000, // el modelo de IA tarda más en responder
  aiAnalysisTimeoutMs: 50000, // el análisis de opiniones es una respuesta más larga
  // Clave PÚBLICA de Stripe (modo de prueba). La secreta (sk_test_...) va solo en el .env del backend
  stripePublishableKey: 'pk_test_51UiyDkRX0acHw6NbrbMVMI6kxdMw6KcwIOzv6J8qdPVNIMYik5vlUs9zY9vmIM9mlE2LpOJAAG1aofUw48Vo5eRP00GI5v19YG',
};
