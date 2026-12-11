
function addItemToCart(cart, books, id, quantity = 1) {
    const book = books.find(b => b.Id === Number(id));

    if (!book) {
        return {
            cart: [...cart],
            added: false,
            reason: "not-found"
        };
    }

    const nextCart = cart.map(item => ({ ...item }));
    const existing = nextCart.find(item => item.id === book.Id);

    if (existing) {
        existing.quantity = Math.min(20, existing.quantity + quantity);
    } else {
        nextCart.push({
            id: book.Id,
            quantity: Math.min(20, quantity)
        });
    }

    return {
        cart: nextCart,
        added: true,
        reason: null
    };
}

function calculateCartTotals(cart, books, coupon) {
    let subtotal = 0;

    for (const item of cart) {
        const book = books.find(b => b.Id === item.id);

        if (book) {
            subtotal += Number(book.Price) * item.quantity;
        }
    }

    const discount = coupon === "GIAM10"
        ? Math.round(subtotal * 0.1)
        : 0;

    return {
        subtotal,
        discount,
        total: subtotal - discount
    };
}

// Cho phép sử dụng trong trình duyệt
const CartUtils = {
    addItemToCart,
    calculateCartTotals
};

if (typeof window !== "undefined") {
    window.CartUtils = CartUtils;
}

// Cho phép sử dụng trong Node.js để kiểm thử
if (typeof module !== "undefined") {
    module.exports = CartUtils;
}
