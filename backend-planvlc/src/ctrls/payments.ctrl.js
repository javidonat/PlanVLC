import paymentsService from "../services/payments.service.js";

// POST /api/payments/:orderId/intent → 200 { clientSecret, status } del PaymentIntent del pedido (uno por pedido)
const postIntent = async (req, res, next) => {
  try {
    const data = await paymentsService.createIntent(req.user, req.params.orderId);
    res.status(200).json({ ok: true, data });
  } catch (error) {
    next(error);
  }
};

// POST /api/payments/:orderId/confirm → 200 con el pedido. Si ya estaba pagado, 200 sin volver a confirmar
const postConfirm = async (req, res, next) => {
  try {
    const { alreadyPaid, order } = await paymentsService.confirm(req.user, req.params.orderId);
    res.status(200).json({ ok: true, message: alreadyPaid ? "Este pedido ya estaba pagado" : "¡Pago realizado! Tus entradas están confirmadas", data: order });
  } catch (error) {
    next(error);
  }
};

export default { postIntent, postConfirm };
