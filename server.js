const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
const PORT = 3000;


// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Database setup
const db = new sqlite3.Database('grocery_store.db');

// Initialize database tables
db.serialize(() => {
    // Products table
    db.run(`CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        sku TEXT UNIQUE NOT NULL,
        category TEXT,
        price REAL NOT NULL,
        stock INTEGER NOT NULL,
        min_stock INTEGER DEFAULT 10,
        supplier TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Customers table
    db.run(`CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE,
        phone TEXT,
        address TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Orders table
    db.run(`CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_id INTEGER,
        total_amount REAL NOT NULL,
        status TEXT DEFAULT 'pending',
        order_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (customer_id) REFERENCES customers (id)
    )`);

    // Order items table
    db.run(`CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER,
        product_id INTEGER,
        quantity INTEGER NOT NULL,
        unit_price REAL NOT NULL,
        FOREIGN KEY (order_id) REFERENCES orders (id),
        FOREIGN KEY (product_id) REFERENCES products (id)
    )`);

    // Purchases table (from suppliers)
    db.run(`CREATE TABLE IF NOT EXISTS purchases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        supplier TEXT NOT NULL,
        total_amount REAL NOT NULL,
        status TEXT DEFAULT 'pending',
        purchase_date DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Purchase items table
    db.run(`CREATE TABLE IF NOT EXISTS purchase_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        purchase_id INTEGER,
        product_id INTEGER,
        quantity INTEGER NOT NULL,
        unit_cost REAL NOT NULL,
        FOREIGN KEY (purchase_id) REFERENCES purchases (id),
        FOREIGN KEY (product_id) REFERENCES products (id)
    )`);

    // Insert sample data
    db.get("SELECT COUNT(*) as count FROM products", (err, row) => {
        if (row.count === 0) {
            const sampleProducts = [
                ['Fresh Apples', 'APL-001', 'Fruits', 2.99, 150, 'Farm Fresh Co'],
                ['Organic Bananas', 'BAN-002', 'Fruits', 1.50, 85, 'Organic Farms'],
                ['Whole Milk (Gallon)', 'MLK-003', 'Dairy', 4.25, 25, 'Dairy Best'],
                ['Cereal Box (Large)', 'CRL-004', 'Breakfast', 3.75, 210, 'Morning Foods'],
                ['Brown Bread', 'BRD-005', 'Bakery', 2.50, 45, 'Local Bakery'],
                ['Chicken Breast', 'CHK-006', 'Meat', 8.99, 30, 'Fresh Meats'],
                ['Tomatoes', 'TOM-007', 'Vegetables', 1.99, 120, 'Garden Fresh'],
                ['Rice (5kg)', 'RIC-008', 'Grains', 15.50, 60, 'Rice Mills']
            ];

            sampleProducts.forEach(product => {
                db.run(`INSERT INTO products (name, sku, category, price, stock, supplier) 
                       VALUES (?, ?, ?, ?, ?, ?)`, product);
            });
        }
    });

    db.get("SELECT COUNT(*) as count FROM customers", (err, row) => {
        if (row.count === 0) {
            const sampleCustomers = [
                ['John Doe', 'john@email.com', '+1234567890', '123 Main St'],
                ['Jane Smith', 'jane@email.com', '+1234567891', '456 Oak Ave'],
                ['Bob Wilson', 'bob@email.com', '+1234567892', '789 Pine St'],
                ['Alice Brown', 'alice@email.com', '+1234567893', '321 Elm St']
            ];

            sampleCustomers.forEach(customer => {
                db.run(`INSERT INTO customers (name, email, phone, address) 
                       VALUES (?, ?, ?, ?)`, customer);
            });
        }
    });
});

// === API ROUTES ===

// Dashboard APIs
app.get('/api/dashboard/overview', (req, res) => {
    const queries = {
        totalProducts: new Promise((resolve) => {
            db.get("SELECT COUNT(*) as count FROM products", (err, row) => {
                resolve(row ? row.count : 0);
            });
        }),
        totalOrders: new Promise((resolve) => {
            db.get("SELECT COUNT(*) as count FROM orders", (err, row) => {
                resolve(row ? row.count : 0);
            });
        }),
        totalStock: new Promise((resolve) => {
            db.get("SELECT SUM(stock) as total FROM products", (err, row) => {
                resolve(row ? row.total : 0);
            });
        }),
        outOfStock: new Promise((resolve) => {
            db.get("SELECT COUNT(*) as count FROM products WHERE stock <= min_stock", (err, row) => {
                resolve(row ? row.count : 0);
            });
        }),
        totalCustomers: new Promise((resolve) => {
            db.get("SELECT COUNT(*) as count FROM customers", (err, row) => {
                resolve(row ? row.count : 0);
            });
        })
    };

    Promise.all([queries.totalProducts, queries.totalOrders, queries.totalStock, queries.outOfStock, queries.totalCustomers])
        .then(([totalProducts, totalOrders, totalStock, outOfStock, totalCustomers]) => {
            res.json({
                totalProducts,
                totalOrders,
                totalStock,
                outOfStock,
                totalCustomers: Math.floor(totalCustomers * 145.7) // Scale up for demo
            });
        });
});

app.get('/api/dashboard/sales-data', (req, res) => {
    // Mock sales data for different stores
    const salesData = [
        { name: 'Gateway Mall', percentage: 87.4, sales: 125000 },
        { name: 'The Bazaars Fair', percentage: 72.1, sales: 98000 },
        { name: 'Westend Plaza', percentage: 68.8, sales: 89000 },
        { name: 'Blue Harbor', percentage: 54.9, sales: 67000 },
        { name: 'Nebula Hypermart', percentage: 39.4, sales: 45000 },
        { name: 'Centrum Galleria', percentage: 34.6, sales: 38000 },
        { name: 'Fresh Treasures', percentage: 27.4, sales: 29000 },
        { name: 'Wholefood Mart', percentage: 21.3, sales: 23000 },
        { name: 'MegaMarket', percentage: 19.7, sales: 21000 },
        { name: 'FoodieParks', percentage: 17.8, sales: 19000 }
    ];
    res.json(salesData);
});

// Products/Inventory APIs
app.get('/api/products', (req, res) => {
    db.all("SELECT * FROM products ORDER BY name", (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

app.post('/api/products', (req, res) => {
    const { name, sku, category, price, stock, min_stock, supplier } = req.body;
    db.run(`INSERT INTO products (name, sku, category, price, stock, min_stock, supplier) 
            VALUES (?, ?, ?, ?, ?, ?, ?)`, 
           [name, sku, category, price, stock, min_stock || 10, supplier], 
           function(err) {
               if (err) return res.status(500).json({ error: err.message });
               res.json({ id: this.lastID, message: 'Product created successfully' });
           });
});

app.put('/api/products/:id', (req, res) => {
    const { name, sku, category, price, stock, min_stock, supplier } = req.body;
    db.run(`UPDATE products SET name=?, sku=?, category=?, price=?, stock=?, min_stock=?, supplier=?, updated_at=CURRENT_TIMESTAMP 
            WHERE id=?`, 
           [name, sku, category, price, stock, min_stock, supplier, req.params.id], 
           function(err) {
               if (err) return res.status(500).json({ error: err.message });
               res.json({ message: 'Product updated successfully' });
           });
});

app.delete('/api/products/:id', (req, res) => {
    db.run("DELETE FROM products WHERE id = ?", req.params.id, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Product deleted successfully' });
    });
});

// Customers APIs
app.get('/api/customers', (req, res) => {
    db.all("SELECT * FROM customers ORDER BY name", (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

app.post('/api/customers', (req, res) => {
    const { name, email, phone, address } = req.body;
    db.run(`INSERT INTO customers (name, email, phone, address) VALUES (?, ?, ?, ?)`, 
           [name, email, phone, address], 
           function(err) {
               if (err) return res.status(500).json({ error: err.message });
               res.json({ id: this.lastID, message: 'Customer created successfully' });
           });
});

app.put('/api/customers/:id', (req, res) => {
    const { name, email, phone, address } = req.body;
    db.run(`UPDATE customers SET name=?, email=?, phone=?, address=? WHERE id=?`, 
           [name, email, phone, address, req.params.id], 
           function(err) {
               if (err) return res.status(500).json({ error: err.message });
               res.json({ message: 'Customer updated successfully' });
           });
});

app.delete('/api/customers/:id', (req, res) => {
    db.run("DELETE FROM customers WHERE id = ?", req.params.id, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Customer deleted successfully' });
    });
});

// Orders APIs
app.get('/api/orders', (req, res) => {
    db.all(`SELECT o.*, c.name as customer_name 
            FROM orders o 
            LEFT JOIN customers c ON o.customer_id = c.id 
            ORDER BY o.order_date DESC`, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

app.get('/api/orders/:id', (req, res) => {
    db.get(`SELECT o.*, c.name as customer_name, c.email, c.phone 
            FROM orders o 
            LEFT JOIN customers c ON o.customer_id = c.id 
            WHERE o.id = ?`, req.params.id, (err, order) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!order) return res.status(404).json({ error: 'Order not found' });

        db.all(`SELECT oi.*, p.name as product_name, p.sku 
                FROM order_items oi 
                JOIN products p ON oi.product_id = p.id 
                WHERE oi.order_id = ?`, req.params.id, (err, items) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ ...order, items });
        });
    });
});

app.post('/api/orders', (req, res) => {
    const { customer_id, items } = req.body;
    const total_amount = items.reduce((sum, item) => sum + (item.quantity * item.unit_price), 0);

    db.run(`INSERT INTO orders (customer_id, total_amount) VALUES (?, ?)`, 
           [customer_id, total_amount], 
           function(err) {
               if (err) return res.status(500).json({ error: err.message });
               
               const order_id = this.lastID;
               const stmt = db.prepare(`INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)`);
               
               items.forEach(item => {
                   stmt.run([order_id, item.product_id, item.quantity, item.unit_price]);
                   // Update product stock
                   db.run(`UPDATE products SET stock = stock - ? WHERE id = ?`, [item.quantity, item.product_id]);
               });
               
               stmt.finalize();
               res.json({ id: order_id, message: 'Order created successfully' });
           });
});

// Purchases APIs
app.get('/api/purchases', (req, res) => {
    db.all("SELECT * FROM purchases ORDER BY purchase_date DESC", (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

app.post('/api/purchases', (req, res) => {
    const { supplier, items } = req.body;
    const total_amount = items.reduce((sum, item) => sum + (item.quantity * item.unit_cost), 0);

    db.run(`INSERT INTO purchases (supplier, total_amount) VALUES (?, ?)`, 
           [supplier, total_amount], 
           function(err) {
               if (err) return res.status(500).json({ error: err.message });
               
               const purchase_id = this.lastID;
               const stmt = db.prepare(`INSERT INTO purchase_items (purchase_id, product_id, quantity, unit_cost) VALUES (?, ?, ?, ?)`);
               
               items.forEach(item => {
                   stmt.run([purchase_id, item.product_id, item.quantity, item.unit_cost]);
                   // Update product stock
                   db.run(`UPDATE products SET stock = stock + ? WHERE id = ?`, [item.quantity, item.product_id]);
               });
               
               stmt.finalize();
               res.json({ id: purchase_id, message: 'Purchase created successfully' });
           });
});

// Reports APIs
app.get('/api/reports/sales', (req, res) => {
    const { period = '7' } = req.query;
    
    // Mock sales report data
    const salesReport = {
        totalSales: 45280.50,
        totalOrders: 234,
        averageOrderValue: 193.42,
        topProducts: [
            { name: 'Fresh Apples', sales: 1250, revenue: 3737.50 },
            { name: 'Whole Milk', sales: 890, revenue: 3782.50 },
            { name: 'Brown Bread', sales: 675, revenue: 1687.50 }
        ],
        salesByDay: [
            { date: '2024-01-15', sales: 6420 },
            { date: '2024-01-16', sales: 7250 },
            { date: '2024-01-17', sales: 5890 },
            { date: '2024-01-18', sales: 8150 },
            { date: '2024-01-19', sales: 6890 },
            { date: '2024-01-20', sales: 7340 },
            { date: '2024-01-21', sales: 8240 }
        ]
    };
    
    res.json(salesReport);
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log('Database initialized successfully');
}); 
