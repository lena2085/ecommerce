const express = require("express");
const cors = require("cors");
const db = require("./db");
const bcrypt = require("bcrypt");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

app.get("/", (req, res) => {
    res.send("E-commerce Backend Running 🚀");
});

app.get("/categories", (req, res) => {
    const sql = "SELECT * FROM Category";

    db.query(sql, (err, result) => {
        if (err) {
            console.log(err);
            return res.status(500).send(err);
        }
        res.json(result);
    });
});


app.get("/products", (req, res) => {
    const sql = `
        SELECT 
            p.product_id,
            p.product_name,
            p.price,
            p.stock,
            p.image_url,
            p.category_id,
            c.category_name
        FROM Product p
        JOIN Category c 
        ON p.category_id = c.category_id
    `;

    db.query(sql, (err, result) => {
        if (err) {
            console.error(err);
            res.status(500).send("Error fetching products");
        } else {
            res.json(result);
        }
    });
});

app.get("/invoice/:orderId", (req,res)=>{

const orderId = req.params.orderId;

const sql = "SELECT * FROM invoice_view WHERE order_id = ?";

db.query(sql,[orderId],(err,result)=>{

if(err){
return res.status(500).json(err);
}

res.json(result);

});

});

app.post("/products", (req, res) => {
    const { product_name, price, stock, category_id, role } = req.body;

    if (role !== "admin") {
        return res.status(403).send("Access denied ❌ Admin only");
    }

    const sql = `
        INSERT INTO Product (product_name, price, stock, category_id)
        VALUES (?, ?, ?, ?)
    `;

    db.query(sql, [product_name, price, stock, category_id], (err, result) => {
        if (err) {
            console.error(err);
            res.status(500).send("Error adding product");
        } else {
            res.json({ message: "Product added successfully ✅" });
        }
    });
});

app.put("/products/:id", (req, res) => {
    const productId = req.params.id;
    const { product_name, price, stock, category_id } = req.body;

    const sql = `
        UPDATE Product 
        SET product_name = ?, price = ?, stock = ?, category_id = ?
        WHERE product_id = ?
    `;

    db.query(sql, [product_name, price, stock, category_id, productId], (err, result) => {
        if (err) {
            console.error(err);
            res.status(500).send("Error updating product");
        } else {
            res.json({ message: "Product updated successfully ✅" });
        }
    });
});

app.delete("/products/:id", (req, res) => {
    const productId = req.params.id;

    const sql = "DELETE FROM Product WHERE product_id = ?";

    db.query(sql, [productId], (err, result) => {
        if (err) {
            console.error(err);
            res.status(500).send("Error deleting product");
        } else {
            res.json({ message: "Product deleted successfully 🗑️" });
        }
    });
});

app.put("/update-stock/:id", (req, res) => {
    const productId = req.params.id;
    const { stock } = req.body;

    const sql = "UPDATE Product SET stock = ? WHERE product_id = ?";

    db.query(sql, [stock, productId], (err, result) => {
        if (err) {
            console.error(err);
            return res.status(500).send("Error updating stock");
        }
        res.json({ message: "Stock updated successfully ✅" });
    });
});

app.post("/signup", async (req, res) => {
    const { name, email, password } = req.body;

    // Gmail validation
    if (!email.endsWith("@gmail.com")) {
        return res.status(400).json({ error: "Only Gmail allowed" });
    }

    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{6,}$/;

if (!passwordRegex.test(password)) {
    return res.status(400).json({
        error: "Password must be at least 6 characters and include uppercase, lowercase, and a number"
    });
}

    try {
        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        const sql = "INSERT INTO Users (name, email, password, role) VALUES (?, ?, ?, ?)";

        db.query(sql, [name, email, hashedPassword, "user"], (err, result) => {
            if (err) {
                console.error(err);
                return res.status(500).send("Signup failed");
            }
 const userId = result.insertId;  // 🔥 GET NEW USER ID

            // 🔥 ADD THIS: create customer linked to user
           const customerSql = `
INSERT INTO Customer (customer_name, email, phone, city, user_id)
VALUES (?, ?, ?, ?, ?)
`;

db.query(customerSql, [name, email, null, null, userId], (err2) => {
                if (err2) {
                    console.error(err2);
                    return res.status(500).send("Customer creation failed");
                }
            res.json({ message: "Signup successful ✅" });
        });
         });

    } catch (error) {
        console.error(error);
        res.status(500).send("Error hashing password");
    }
});

app.post("/login", async (req, res) => {
    const { email, password } = req.body;

    const sql = "SELECT * FROM Users WHERE email = ?";

    db.query(sql, [email], async (err, result) => {
        if (err) {
            return res.status(500).send("Server error");
        }

        if (result.length === 0) {
            return res.status(401).send("User not found");
        }

        const user = result[0];

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(401).send("Invalid password");
        }
// 🔥 ADMIN LOGIN (NO CUSTOMER NEEDED)
if (user.role === "admin") {
    return res.json({
        message: "Login successful",
        role: user.role,
        name: user.name,
        userId: user.user_id
    });
}

// 🔥 NORMAL USER → NEED CUSTOMER
const customerSql = "SELECT customer_id FROM Customer WHERE user_id = ?";

db.query(customerSql, [user.user_id], (err2, customerResult) => {
    if (err2 || customerResult.length === 0) {
        return res.status(500).send("Customer not found");
    }

    const customerId = customerResult[0].customer_id;

    res.json({
        message: "Login successful",
        role: user.role,
        name: user.name,
        userId: user.user_id,
        customerId
    });
});
    });
});

app.post("/place-order", (req, res) => {
    const { customerId, cart } = req.body;

    let total = 0;

    db.beginTransaction(err => {
        if (err) return res.status(500).json(err);

        // Step 1: Calculate total
        cart.forEach(product => {
            total += Number(product.price) * Number(product.quantity || 1);
        });

        const orderSql =
            "INSERT INTO Orders(customer_id, total_amount, status) VALUES (?, ?, ?)";

        db.query(orderSql, [customerId, total, "Pending"], (err, result) => {
            if (err) {
                return db.rollback(() => res.status(500).json(err));
            }

            const orderId = result.insertId;
            let completed = 0;

            cart.forEach(product => {

                // 🔥 STEP 2: Check stock
                db.query(
                    "SELECT stock FROM Product WHERE product_id = ?",
                    [product.id],
                    (err, stockResult) => {

                        if (err || stockResult.length === 0) {
                            return db.rollback(() =>
                                res.status(500).json({ error: "Product error" })
                            );
                        }

                        const currentStock = stockResult[0].stock;
                        const qty = product.quantity || 1;

                        if (currentStock < qty) {
                            return db.rollback(() =>
                                res.status(400).json({
                                    error: `Product ID ${product.id} is out of stock`
                                })
                            );
                        }

                        // 🔥 STEP 3: Insert order item
                        const itemSql =
                            "INSERT INTO Order_Items(order_id, product_id, quantity, price_at_purchase) VALUES (?, ?, ?, ?)";

                        db.query(
                            itemSql,
                            [orderId, product.id, qty, product.price],
                            err => {
                                if (err) {
                                    return db.rollback(() =>
                                        res.status(500).json(err)
                                    );
                                }

                                // 🔥 STEP 4: Update stock
                                db.query(
                                    "UPDATE Product SET stock = stock - ? WHERE product_id = ?",
                                    [qty, product.id]
                                );

                                completed++;

                                // ✅ COMMIT when all done
                                if (completed === cart.length) {
                                    db.commit(err => {
                                        if (err) {
                                            return db.rollback(() =>
                                                res.status(500).json(err)
                                            );
                                        }

                                        db.query(
                                            "SELECT product_id, stock FROM Product",
                                            (err, stockData) => {
                                                if (err) {
                                                    return res.status(500).json(err);
                                                }

                                                res.json({
                                                    success: true,
                                                    message: "Order placed successfully ✅",
                                                    orderId,
                                                    updatedStock: stockData
                                                });
                                            }
                                        );
                                    });
                                }
                            }
                        );
                    }
                );
            }); // ✅ THIS WAS MISSING
        });
    });
});

app.get("/my-orders/:customerId", (req, res) => {

    const customerId = req.params.customerId;

    const query = `
    SELECT 
        o.order_id,
        o.order_date,
        o.total_amount,
        o.status,
        oi.quantity,
        oi.price_at_purchase,
        p.product_name
    FROM Orders o
    JOIN Order_Items oi ON o.order_id = oi.order_id
    JOIN Product p ON oi.product_id = p.product_id
    WHERE o.customer_id = ?
    ORDER BY o.order_id DESC
    `;

    db.query(query, [customerId], (err, result) => {
        if (err) return res.status(500).json(err);

        res.json(result);
    });
});

// 🔹 TOTAL REVENUE (AGGREGATE FUNCTION - SUM)
app.get("/total-revenue", (req, res) => {
    const sql = "SELECT SUM(total_amount) AS revenue FROM Orders";

    db.query(sql, (err, result) => {
        if (err) {
            return res.status(500).json(err);
        }

        res.json(result[0]);
    });
});


app.listen(3000, () => {
    console.log("Server running on http://localhost:3000");
});