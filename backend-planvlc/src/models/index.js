// Registra todos los modelos de una vez. Hace falta para que populate() encuentre
// los modelos referenciados (Category, Venue...) aunque nadie los haya importado antes.
import Plan from "./plan.model.js";
import Session from "./session.model.js";
import Organizer from "./organizer.model.js";
import Category from "./category.model.js";
import Venue from "./venue.model.js";
import Image from "./image.model.js";
import Role from "./role.model.js";
import User from "./user.model.js";
import Profile from "./profile.model.js";
import Comment from "./comment.model.js";
import Like from "./like.model.js";
import Cart from "./cart.model.js";
import CartItem from "./cartItem.model.js";
import IdempotencyKey from "./idempotencyKey.model.js";
import Order from "./order.model.js";
import OrderItem from "./orderItem.model.js";
import Payment from "./payment.model.js";
import Booking from "./booking.model.js";
import RefreshToken from "./refreshToken.model.js";
import RevokedToken from "./revokedToken.model.js";

export { Plan, Session, Organizer, Category, Venue, Image, Role, User, Profile, Comment, Like, Cart, CartItem, IdempotencyKey, Order, OrderItem, Payment, Booking, RefreshToken, RevokedToken };
