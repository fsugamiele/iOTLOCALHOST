//requires 
const express = require("express");
const mongoose = require("mongoose");
const morgan = require("morgan");
const cors = require("cors");
const colors = require("colors");



require('dotenv').config();

//instances
const app = express();

//express config
app.use(morgan("tiny"));
// DEC-REF-98 (#73): el upload de PDF (base64) de /equipmentsheet/extract
// supera el default de 100kb. Parser de 25mb SOLO para esa ruta, antes del
// global (body-parser salta requests ya parseados: el global no lo retoca).
app.use("/api/equipmentsheet/extract", express.json({ limit: "25mb" }));
app.use(express.json());
app.use(
  express.urlencoded({
    extended: true
  })
);
app.use(cors());

//express routes
require("./routes/bridges/tasmota.js"); // registers global.startTasmotaBridge
app.use("/api", require("./routes/devices.js"));
app.use("/api", require("./routes/sites.js"));
app.use("/api", require("./routes/zones.js"));
app.use("/api", require("./routes/forensic.js"));
app.use("/api", require("./routes/simulator.js"));
app.use("/api", require("./routes/users.js"));
app.use("/api", require("./routes/templates.js"));
app.use("/api", require("./routes/webhooks.js"));
app.use("/api", require("./routes/emqxapi.js"));
app.use("/api", require("./routes/alarms.js"));
app.use("/api", require("./routes/rules.js"));
app.use("/api", require("./routes/rulepacks.js"));
app.use("/api", require("./routes/dataprovider.js"));
app.use("/api", require("./routes/dashboard_noc.js"));
app.use("/api", require("./routes/equipmentsheets.js"));  // D-4 montaje permanente (Franco, #68). Sin interruptor: exposición directa firmada junto a S3/S4
app.use("/api", require("./routes/controllerprofiles.js"));  // spec_perfiles_controladora (Franco 2026-10-20)
app.use("/api", require("./routes/equipmentmodels.js"));  // spec_modelos_documentos_equipo B2 (DEC-REF-152 · Qa12)
app.use("/api", require("./routes/equipmentdocs.js"));  // spec_modelos_documentos_equipo B3b (GridFS + busboy, P2)
app.use("/api", require("./routes/analysis.js"));  // spec_analisis_f4_f5 F4b (DEC-REF-152 · Qa6) — análisis de equipo con caché 1 h
app.use("/api", require("./routes/operators.js"));  // DEC-REF-97 D-3 (#72) — operator por API; cierra la pata de alta directa en Mongo de BACKLOG-TENANT-11
app.use("/api", require("./routes/panellayouts.js"));  // DEC-REF-101 D-8 (#76) — Panel diseñable por usuario (layout+settings en Mongo)
app.use("/api", require("./routes/qa.js"));  // DEC-REF-140 — API de lectura /api/qa/* (Supervisor de Calidad): overview/inventory/findings/mute + proxy backtest

module.exports = app;

//listener
app.listen(process.env.API_PORT, () => {
  console.log("API server listening on port " + process.env.API_PORT);
});


if (process.env.SSLREDIRECT == "true"){

  const app2 = express();

  app2.listen(3002, function(){
    console.log("Listening on port 3002 (for redirect to ssl)");
  });
  
  app2.all('*', function(req, res){
    console.log("NO SSL ACCESS ... REDIRECTING...");
    return res.redirect("https://" + req.headers["host"] + req.url);
  });
}



//Mongo Connection
const mongoUserName = process.env.MONGO_USERNAME;
const mongoPassword = process.env.MONGO_PASSWORD;
const mongoHost = process.env.MONGO_HOST;
const mongoPort = process.env.MONGO_PORT;
const mongoDatabase = process.env.MONGO_DATABASE;

var uri =
  "mongodb://" +
  mongoUserName +
  ":" +
  mongoPassword +
  "@" +
  mongoHost +
  ":" +
  mongoPort +
  "/" +
  mongoDatabase;

  console.log(`Mongo: ${mongoHost}:${mongoPort}/${mongoDatabase}`);   // H3: sin usuario ni contraseña

const options = {
  useNewUrlParser: true,
  useCreateIndex: true,
  useUnifiedTopology: true,
  useFindAndModify: false,
  authSource: "admin"
};

mongoose.connect(uri, options).then(
  async () => {
    console.log("\n");
    console.log("*******************************".green);
    console.log("✔ Mongo Successfully Connected!".green);
    console.log("*******************************".green);
    console.log("\n");
    await global.check_mqtt_superuser();
    global.startMqttClient();

  },
  err => {
    console.log("\n");
    console.log("*******************************".red);
    console.log("    Mongo Connection Failed    ".red);
    console.log("*******************************".red);
    console.log("\n");
    console.log(err);
  }
);





