module.exports = function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).json({ error: "Method not allowed." });
  }
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({
    apiKey: "AIzaSyDh47nP5KzUVPN8QTkcMIi1SwBy8wX2NdU",
    authDomain: "wallorawall.com",
    databaseURL: "",
    messagingSenderId: "900030106226",
    projectId: "wallora-9c038",
    storageBucket: "wallora-9c038.firebasestorage.app"
  });
};
