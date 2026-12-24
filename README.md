# ShopSphere – Full-Stack E-Commerce Platform

**ShopSphere** is a full-stack e-commerce web application developed using the MERN stack (MongoDB, Express.js, React.js, and Node.js). It aims to provide a seamless online shopping experience with product discovery, secure authentication, cart and wishlist management, checkout, and order processing.

The project demonstrates practical implementation of modern full-stack development concepts, RESTful APIs, database integration, and role-based access control.

---

## Screenshots

### 1. Home Page



![ShopSphere Home Page](C:\Users\DELL\OneDrive\Pictures\Screenshots 1\Screenshot 2026-12-24 195717.png)

### 2. Login Page

![ShopSphere Login Page](docs/screenshots/login.png)

### 3. Products Page

![ShopSphere Products Page](docs/screenshots/products.png)

### 4. Checkout Page

![ShopSphere Checkout Page](docs/screenshots/checkout.png)

---

## Key Features

### User Authentication and Authorization
- User registration and login.
- JWT-based authentication.
- Role-based access control.
- Support for customer, seller, administrator, and delivery roles.

### Product Management
- Browse products across multiple categories.
- Product search and filtering.
- Featured products, bestsellers, and new arrivals.
- Product details and availability.

### Shopping Experience
- Add products to cart.
- Update product quantities and remove items.
- Wishlist management.
- Address management.
- Checkout and order placement.

### Order and Payment Management
- Order creation and management.
- Cash on Delivery support.
- Razorpay payment gateway integration setup.
- Payment status handling.

### Seller and Admin Features
- Seller management.
- Product management.
- Administrative controls.
- Role-based dashboard access.

---

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React.js, JavaScript, Vite |
| Styling | CSS3, HTML5 |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JWT |
| Payment Integration | Razorpay |
| API | RESTful APIs |
| Development Tools | VS Code, Postman |
| Version Control | Git, GitHub |

---

## Project Structure

```text
ShopSphere-MERN/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   ├── routes/
│   │   └── ...
│   ├── .env.example
│   └── package.json
│
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── middlewares/
│   │   ├── models/
│   │   ├── modules/
│   │   ├── utils/
│   │   └── ...
│   ├── .env.example
│   └── package.json
│
├── docs/
│   └── screenshots/
│       ├── home.png
│       ├── login.png
│       ├── products.png
│       └── checkout.png
│
├── .gitignore
└── README.md
```

---

## Getting Started

Follow these instructions to run ShopSphere locally.

### Prerequisites

Make sure you have installed:

- Node.js and npm
- MongoDB Atlas account or a local MongoDB instance
- Git
- Code editor (VS Code recommended)

### 1. Clone the Repository

```bash
git clone https://github.com/PatilNikita18/ShopSphere-MERN.git
cd ShopSphere-MERN
```

### 2. Configure the Backend

Navigate to the backend directory:

```bash
cd backend
npm install
```

Create a `.env` file in the backend folder using `.env.example` as a reference.

Configure the required environment variables:

```env
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173

MONGODB_URI=your_mongodb_connection_string
JWT_ACCESS_SECRET=your_jwt_secret

RAZORPAY_KEY_ID=your_razorpay_key_id
RAZORPAY_KEY_SECRET=your_razorpay_key_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret
```

Add any other variables required by the backend `.env.example`.

Start the backend server:

```bash
npm run dev
```

Backend runs at:

`http://localhost:5000`

### 3. Configure the Frontend

Open a separate terminal and navigate to the frontend directory:

```bash
cd frontend
npm install
```

Create a `.env` file using the frontend `.env.example` file.

For local development with the configured Vite proxy, the API URL can remain empty:

```env
VITE_API_URL=
```

Start the frontend:

```bash
npm run dev
```

Frontend runs at:

`http://localhost:5173`

### 4. Seed Demo Data

If the project includes the seed script, run it from the backend directory:

```bash
npm run seed
```

This creates sample data and demo accounts in your configured database.

---

## Demo Accounts

The following accounts are available when using the project's seeded development database.

| Role | Email | Password |
|---|---|---|
| Admin | admin@shopsphere.test | Admin@12345 |
| Seller | seller@shopsphere.test | Seller@12345 |
| Customer | customer@shopsphere.test | Customer@12345 |
| Delivery | delivery@shopsphere.test | Delivery@12345 |

**Note:** These credentials are intended only for local development and testing. Do not use them in a production environment.

---

## Environment Configuration

ShopSphere uses separate environment configuration files for the frontend and backend.

| File | Purpose |
|---|---|
| `backend/.env` | Database, authentication, server, and payment configuration |
| `frontend/.env` | Frontend API configuration |
| `backend/.env.example` | Backend configuration template |
| `frontend/.env.example` | Frontend configuration template |

**Security:** Actual `.env` files containing credentials and secrets must never be committed to GitHub.

---

## Learning Outcomes

While developing ShopSphere, I gained practical experience in:

- Building responsive user interfaces using React.
- Developing backend services using Node.js and Express.js.
- Designing and integrating RESTful APIs.
- Managing application data using MongoDB and Mongoose.
- Implementing authentication and role-based authorization.
- Managing shopping cart, wishlist, and order workflows.
- Integrating third-party payment gateway functionality.
- Using Git and GitHub for source code management.

---

## Future Enhancements

- Advanced product recommendation system.
- Product reviews and ratings.
- Improved analytics and reporting dashboards.
- Enhanced search and filtering.
- Production deployment and performance optimization.
- Additional security and scalability improvements.

---

## Author

**Nikita Patil**  
B.Tech – Information Technology

GitHub: [@PatilNikita18](https://github.com/PatilNikita18)

Project Repository: [ShopSphere-MERN](https://github.com/PatilNikita18/ShopSphere-MERN)

---

## Conclusion

ShopSphere represents my practical journey in developing a full-stack e-commerce application using modern web technologies. Building this project has strengthened my understanding of frontend and backend development, database integration, API design, authentication, and real-world e-commerce workflows.

This project reflects my commitment to continuous learning, problem-solving, and applying software development concepts to build practical applications. I look forward to enhancing ShopSphere with more advanced features and scalable solutions.

**Thank you for taking the time to explore ShopSphere.**
