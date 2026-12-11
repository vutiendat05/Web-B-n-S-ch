
const test = require("node:test");
const assert = require("node:assert/strict");

const {
    addItemToCart,
    calculateCartTotals
} = require("../public/cart-utils");

const books = [
    { Id: 1, Name: "Lap trinh C++", Price: 100000 },
    { Id: 2, Name: "JavaScript co ban", Price: 200000 }
];

// Test 1: Thêm sách mới vào giỏ hàng
test("Thêm sách mới vào giỏ hàng", () => {
    const result = addItemToCart([], books, 1, 2);

    assert.equal(result.added, true);
    assert.deepEqual(result.cart, [
        { id: 1, quantity: 2 }
    ]);
});

// Test 2: Thêm sách đã có trong giỏ
test("Tăng số lượng sách đã tồn tại", () => {
    const cart = [{ id: 1, quantity: 2 }];

    const result = addItemToCart(cart, books, 1, 3);

    assert.deepEqual(result.cart, [
        { id: 1, quantity: 5 }
    ]);
});

// Test 3: Không cho số lượng vượt quá 20
test("Giới hạn số lượng tối đa là 20", () => {
    const cart = [{ id: 1, quantity: 18 }];

    const result = addItemToCart(cart, books, 1, 5);

    assert.equal(result.cart[0].quantity, 20);
});

// Test 4: Không thêm sách không tồn tại
test("Không thêm sách có ID không tồn tại", () => {
    const result = addItemToCart([], books, 999, 1);

    assert.equal(result.added, false);
    assert.equal(result.reason, "not-found");
    assert.deepEqual(result.cart, []);
});

// Test 5: Tính tổng tiền giỏ hàng
test("Tính tổng tiền khi có sách", () => {
    const cart = [
        { id: 1, quantity: 2 },
        { id: 2, quantity: 1 }
    ];

    const result = calculateCartTotals(cart, books, "");

    assert.equal(result.subtotal, 400000);
    assert.equal(result.discount, 0);
    assert.equal(result.total, 400000);
});

// Test 6: Áp dụng mã giảm giá GIAM10
test("Áp dụng mã giảm giá GIAM10", () => {
    const cart = [{ id: 1, quantity: 2 }];

    const result = calculateCartTotals(cart, books, "GIAM10");

    assert.equal(result.subtotal, 200000);
    assert.equal(result.discount, 20000);
    assert.equal(result.total, 180000);
});

// Test 7: Mã giảm giá không hợp lệ
test("Không giảm giá với mã không hợp lệ", () => {
    const cart = [{ id: 1, quantity: 2 }];

    const result = calculateCartTotals(cart, books, "SAI10");

    assert.equal(result.discount, 0);
    assert.equal(result.total, 200000);
});

// Test 8: Giỏ hàng trống
test("Tính tổng tiền khi giỏ hàng trống", () => {
    const result = calculateCartTotals([], books, "");

    assert.equal(result.subtotal, 0);
    assert.equal(result.discount, 0);
    assert.equal(result.total, 0);
});

// Test 9: Bỏ qua sách không tồn tại trong danh sách sách
test("Bỏ qua ID sách không tồn tại khi tính tiền", () => {
    const cart = [
        { id: 999, quantity: 2 },
        { id: 1, quantity: 1 }
    ];

    const result = calculateCartTotals(cart, books, "");

    assert.equal(result.subtotal, 100000);
    assert.equal(result.total, 100000);
});
