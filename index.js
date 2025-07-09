const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
dotenv.config();
const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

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

    //get all employee data
    app.get("/all-employee-data", async (req, res) => {
      const filter = { role: "Employee" };
      const result = await employeesCollection.find(filter).toArray();
      res.send(result);
    });

    //all verified employee
    app.get("/all/verified/employee", async (req, res) => {
      const status = req.query.status;
      const result = await employeesCollection.find({ status }).toArray();
      res.send(result);
    });

    // employee fired api
    app.patch("/fired/employee/:id", async (req, res) => {
      const id = req.params.id;
      const filter = { _id: new ObjectId(id) };
      const updateDoc = {
        $set: { isFire: "Fired" },
      };
      const result = await employeesCollection.updateOne(
        filter,
        updateDoc
      );
      res.send(result);
    });

    //employee role updated
    app.patch("/update/employee/role/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };

      const updatedDoc = {
        $set: {
          role: "HR",
        },
      };

      const result = await employeesCollection.updateOne(query, updatedDoc);
      res.send(result);
    });

    //get single employee data
    app.get("/all-employee-data", async (req, res) => {
      const filter = { role: "Employee" };
      const result = await employeesCollection.find(filter).toArray();
      res.send(result);
    });

    //employee status update
    app.patch("/employee/update/status/:id", async (req, res) => {
      const id = req.params.id;

      const filter = { _id: new ObjectId(id) };
      const updatedDoc = {
        $set: {
          status: "verified",
        },
      };

      const result = await employeesCollection.updateOne(filter, updatedDoc);
      res.send(result);
    });

    //inserted new employeeData
    app.post("/employee-data", async (req, res) => {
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
    app.get("/employee-work-data", async (req, res) => {
      const email = req.query.email;
      console.log(email);
      const filter = { email };
      const result = await employeesWorkDataCollection.find(filter).toArray();
      res.send(result);
    });

    // server.js or routes/work.js
    app.get("/api/employee-work-data", async (req, res) => {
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
    app.post("/employee-work-data", async (req, res) => {
      const newData = req.body;

      const result = await employeesWorkDataCollection.insertOne(newData);

      res.send(result);
    });

    app.put("/employee-work-data/:id", async (req, res) => {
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
    });

    // employee single data delete throw id
    app.delete("/employee-work-data/:id", async (req, res) => {
      const id = req.params.id;
      const filter = { _id: new ObjectId(id) };

      const result = await employeesWorkDataCollection.deleteOne(filter);

      res.send(result);
    });

    app.get("/unpaid/employee", async (req, res) => {
      const status = req.query.status;
      const filter = {status}

      const result = await employeePaymentRequest.find(filter).toArray()
      res.send(result)
    })

    app.post("/employee/payment/request", async (req, res) => {
      const payRequestData = req.body;

      const result = await employeePaymentRequest.insertOne(payRequestData);
      res.send(result);
    });

    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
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
