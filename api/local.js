import "dotenv/config";
import express from "express";
import app from "./index.js";

app.use(express.static(process.cwd()));
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`ShoeShack running at http://localhost:${port}`));
