const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
dotenv.config();
const { default: Stripe } = require("stripe");
const admin = require("firebase-admin");
const app = express();
const port = process.env.PORT || 3000;

const stripe = require("stripe")(process.env.PAYMENT_GATEWAY_KEY);
app.use(cors());
app.use(express.json());

const decoded = Buffer.from(process.env.FB_SERVICE_KEY, "base64").toString(
  "utf8"
);
const serviceAccount = JSON.parse(decoded);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).send("Unauthorized: No token provided");
  }

  const idToken = authHeader.split(" ")[1];

  try {
    const decoded = await admin.auth().verifyIdToken(idToken);
    req.decoded = decoded; // attach user info to request
    next();
  } catch (error) {
    res.status(403).send("Forbidden: Invalid token");
  }
};

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(process.env.MONGODB_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    const db = client.db("employeeDB");
    const employeesCollection = db.collection("employees");
    const employeesWorkDataCollection = db.collection("employeesWorkData");
    const employeePaymentRequest = db.collection("paymentRequest");
    const employeePaymentData = db.collection("paymentData");
    const employeeMessage = db.collection("message");

    //verify admin
    const verifyAdmin = async (req, res, next) => {
      const email = req?.decoded?.email;

      if (!email) {
        return res.status(403).json({ message: "Forbidden" });
      }

      try {
        const user = await employeesCollection.findOne({ email });

        if (user.role === "Admin") {
          next();
        }
      } catch (error) {
        res.status(500).json({ message: "Server error" });
      }
    };

    // verify HR
    const verifyHr = async (req, res, next) => {
      const email = req?.decoded?.email;

      if (!email) {
        return res.status(403).json({ message: "Forbidden" });
      }

      try {
        const user = await employeesCollection.findOne({ email });

        if (user.role === "HR") {
          next();
        }
      } catch (error) {
        res.status(500).json({ message: "Server error" });
      }
    };

    // verify employee
    const verifyEmployee = async (req, res, next) => {
      const email = req?.decoded?.email;

      if (!email) {
        return res.status(403).json({ message: "Forbidden" });
      }

      try {
        const user = await employeesCollection.findOne({ email });

        if (user.role === "Employee") {
          next();
        }
      } catch (error) {
        res.status(500).json({ message: "Server error" });
      }
    };

    //get all employee data
    app.get("/all-employee-data", verifyToken, async (req, res) => {
      const filter = { role: "Employee" };
      const result = await employeesCollection.find(filter).toArray();
      res.send(result);
    });

    //all verified employee
    app.get("/all/verified/employee", verifyToken, async (req, res) => {
      const status = req.query.status;
      const result = await employeesCollection.find({ status }).toArray();
      res.send(result);
    });

    //increase employee salary
    app.patch(
      "/increase/employee/salary/:id",
      verifyToken,
      verifyAdmin,
      async (req, res) => {
        const id = req.params.id;
        const newSalary = req.body.newSalary;
        const filter = { _id: new ObjectId(id) };
        const updatedDoc = {
          $set: {
            salary: newSalary,
          },
        };

        const result = await employeesCollection.updateOne(filter, updatedDoc);
        res.send(result);
      }
    );

    // employee fired api
    app.patch(
      "/fired/employee/:id",
      verifyToken,
      verifyAdmin,
      async (req, res) => {
        const id = req.params.id;
        const filter = { _id: new ObjectId(id) };
        const updateDoc = {
          $set: { isFire: "Fired" },
        };
        const result = await employeesCollection.updateOne(filter, updateDoc);
        res.send(result);
      }
    );

    //employee role updated
    app.patch(
      "/update/employee/role/:id",
      verifyToken,
      verifyAdmin,
      async (req, res) => {
        const id = req.params.id;
        const query = { _id: new ObjectId(id) };

        const updatedDoc = {
          $set: {
            role: "HR",
          },
        };

        const result = await employeesCollection.updateOne(query, updatedDoc);
        res.send(result);
      }
    );

    //single employee payment data
    app.get("/single/employee/data/:id", verifyToken, async (req, res) => {
      const id = req.params.id;

      const result = await employeePaymentData.find({ id }).toArray();
      res.send(result);
    });

    //get single employee data
    app.get("/all-employee-data", verifyToken, async (req, res) => {
      const filter = { role: "Employee" };
      const result = await employeesCollection.find(filter).toArray();
      res.send(result);
    });

    //employee status update
    app.patch(
      "/employee/update/status/:id",
      verifyToken,
      verifyHr,
      async (req, res) => {
        const id = req.params.id;

        const filter = { _id: new ObjectId(id) };
        const updatedDoc = {
          $set: {
            status: "verified",
          },
        };

        const result = await employeesCollection.updateOne(filter, updatedDoc);
        res.send(result);
      }
    );

    //inserted new employeeData
    app.post("/employee-data", verifyToken, async (req, res) => {
      const { email } = req.body;

      if (!email) {
        return res.status(400).json({ message: "Missing name, email or uid" });
      }

      try {
        const existingUser = await employeesCollection.findOne({ email });

        if (existingUser) {
          return res
            .status(200)
            .json({ message: "User already exists", user: existingUser });
        }

        const newEmployee = req.body;

        await employeesCollection.insertOne(newEmployee);
        return res.status(200).json({
          message: "Employee created successfully",
          employee: newEmployee,
        });
      } catch (error) {
        console.error("User insert error:", err);
        return res.status(500).json({ message: "Internal server error" });
      }
    });

    //employee data get throw email query
    app.get("/employee-work-data", verifyToken, async (req, res) => {
      const email = req.query.email;
      const filter = { email };
      const result = await employeesWorkDataCollection.find(filter).toArray();
      res.send(result);
    });

    // server.js or routes/work.js
    app.get("/api/employee-work-data", verifyToken, async (req, res) => {
      try {
        const { name, month } = req.query;

        const query = {};
        if (name) query.name = name;
        if (month) {
          query.date = {
            $regex: new RegExp(`\\s${month.substr(0, 3)}\\s`, "i"),
          };
        }

        const result = await employeesWorkDataCollection.find(query).toArray();
        res.send(result);
      } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
      }
    });

    //employee work data posted
    app.post(
      "/employee-work-data",
      verifyToken,
      verifyEmployee,
      async (req, res) => {
        const newData = req.body;

        const result = await employeesWorkDataCollection.insertOne(newData);

        res.send(result);
      }
    );

    // update employee work data
    app.put(
      "/employee-work-data/:id",
      verifyToken,
      verifyEmployee,
      async (req, res) => {
        const id = req.params.id;
        const updatedData = req.body;
        const filter = { _id: new ObjectId(id) };

        const updatedDoc = {
          $set: updatedData,
        };

        const result = await employeesWorkDataCollection.updateOne(
          filter,
          updatedDoc
        );
        res.send(result);
      }
    );

    // employee single data delete throw id
    app.delete(
      "/employee-work-data/:id",
      verifyToken,
      verifyEmployee,
      async (req, res) => {
        const id = req.params.id;
        const filter = { _id: new ObjectId(id) };

        const result = await employeesWorkDataCollection.deleteOne(filter);

        res.send(result);
      }
    );

    // get unpaid employee data
    app.get("/unpaid/employee", verifyToken, async (req, res) => {
      const status = req.query.status;
      const filter = { status };

      const result = await employeePaymentRequest.find(filter).toArray();
      res.send(result);
    });

    //getting user role to set role
    app.get("/user/role", verifyToken, async (req, res) => {
      const email = req.query.email;
      const filter = { email };

      const result = await employeesCollection.findOne(filter);
      res.send(result);
    });

    //get employee details for bar chart
    app.get("/employee/details/:id", verifyToken, async (req, res) => {
      const id = req.params.id;
      const filter = { _id: new ObjectId(id) };
      const result = await employeesCollection.findOne(filter);
      res.send(result);
    });

    //get employee completed payment data
    app.get("/employee/payment/data", verifyToken, async (req, res) => {
      const email = req.query.email;
      const page = parseInt(req.query.page);
      const size = parseInt(req.query.size);
      const count = await employeePaymentData.estimatedDocumentCount({ email });
      const result = await employeePaymentData
        .find({ email }).sort({createdAt: -1})
        .skip(page * size)
        .limit(size)
        .toArray();
      res.send({ result, document: count });
    });

    //checking employee isFire or not
    app.get("/employee/isFire", async (req, res) => {
      const email = req.query.email;

      const result = await employeesCollection.findOne({email});
      res.send(result)
    })

    //employee payment request
    app.post(
      "/employee/payment/request",
      verifyToken,
      verifyHr,
      async (req, res) => {
        const payRequestData = req.body;

        const result = await employeePaymentRequest.insertOne(payRequestData);
        res.send(result);
      }
    );

    //employee payment data added in new collection
    app.post(
      "/employee/payment/data/:id",
      verifyToken,
      verifyAdmin,
      async (req, res) => {
        const paymentData = req.body;
        const id = req.params.id;
        const result = await employeePaymentData.insertOne(paymentData);
        res.send(result);

        const updatedDoc = {
          $set: {
            paidAt: new Date().toISOString(),
          },
        };

        const filter = { _id: new ObjectId(id) };

        const payment = await employeePaymentRequest.updateOne(
          filter,
          updatedDoc
        );
        res.send(payment);
      }
    );

    // Endpoint to create a payment intent
    app.post("/create-payment-intent", async (req, res) => {
      try {
        const salaryInCents = req.body.salaryInCents;

        // Create a PaymentIntent with the specified amount and currency
        const paymentIntent = await stripe.paymentIntents.create({
          amount: salaryInCents,
          currency: "usd",
          payment_method_types: ["card"],
        });

        // Send the client secret to the client
        res.json({
          clientSecret: paymentIntent.client_secret,
        });
      } catch (error) {
        console.log(error);
        res.status(400).json({ error: error.message });
      }
    });

    //get visitor message
    app.get("/api/contact-messages", async (req, res) => {
      try {
        const messages = await employeeMessage
          .find()
          .sort({ createdAt: -1 })
          .toArray();
        res.json(messages);
      } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Failed to fetch messages" });
      }
    });

    //store data visitor message
    app.post("/api/contact-messages", async (req, res) => {
      const data = req.body;

      const result = await employeeMessage.insertOne(data);
      res.send(result);
    });

    //employees data count with aggregation
    app.get("/employee/count/data", async (req, res) => {
      const pipeline = [
        {
          $facet: {
            // Count total documents
            totalEmployees: [{ $count: "count" }],

            // Count verified employees
            verifiedEmployees: [
              { $match: { status: "verified" } },
              { $count: "count" },
            ],

            // Count unverified employees
            unverifiedEmployees: [
              { $match: { status: "unverified" } },
              { $count: "count" },
            ],

            // Count by role
            totalByRole: [
              {
                $group: {
                  _id: "$role",
                  count: { $sum: 1 },
                },
              },
            ],
          },
        },
      ];

      const result = await employeesCollection.aggregate(pipeline).toArray();

      res.send(result);
    });

    app.get("/employee/work/data/count", async (req, res) => {
      const email = req.query.email;
      const pipeline = [
        {
          // Match documents by email
          $match: { email: "islamemon59@gmail.com" },
        },
        {
          $group: {
            _id: "$email",
            totalTasks: { $sum: 1 },
            totalHours: {
              $sum: { $toInt: "$hours" }, // convert string to integer before summing
            },
          },
        },
      ];

      const result = await employeesWorkDataCollection
        .aggregate(pipeline)
        .toArray();
      res.send(result);
    });

    // await client.db("admin").command({ ping: 1 });
    // console.log(
    //   "Pinged your deployment. You successfully connected to MongoDB!"
    // );
  } finally {
  }
}
run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("Employee Management Server Is Running");
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
