var express = require("express");
var http = require("http");
var Server = require("socket.io").Server;
var path = require("path");
var fs = require("fs");

// Create Express app and HTTP server
var app = express();
var server = http.createServer(app);

// Create Socket.IO instance with the specified path
var io = new Server(server, { path: "/socket.io" });

// Socket.IO connection event
io.on("connection", function (socket) {
    console.log("Client connected:", socket.id);
});

// Use middleware express.json() to parse JSON body
app.use(express.json());

// Define the observe list: teams to ignore for first-solve assignment
var observe = [
    "[A](observer3)",
    "alpaca(observer2)",
    "Drop Skills(observer5)",
    "SPT(observer1)",
    "YesChef(observer4)"
];

// Define the log directory ("Log")
var logDir = path.join(__dirname, "Log");
if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir);
}

// Function to clean the log folder so that at most 300 files remain
function cleanLogFolder() {
    fs.readdir(logDir, function (err, files) {
        if (err) {
            console.error("Error reading log folder:", err);
            return;
        }
        if (files.length > 300) {
            // Since filenames are "updates_TIMESTAMP.json", a lexicographical sort works.
            files.sort();
            var filesToDelete = files.slice(0, files.length - 300);
            filesToDelete.forEach(function (file) {
                var filePath = path.join(logDir, file);
                fs.unlink(filePath, function (err) {
                    if (err) console.error("Error deleting file:", err);
                    else console.log("Deleted old log file:", filePath);
                });
            });
        }
    });
}

// API endpoint for receiving data from Selenium at /update
app.post("/update", function (req, res) {
    // Get the incoming data (expected to be an array of DataProps)
    var body = req.body;
    console.log("Received data:", JSON.stringify(body));

    // Convert DataProps[] to Team[]
    var teams = body.map(function (team) {
        var questions = team.questions.map(function (q) {
            // var new_status = q.score >= 100 ? "correct" : q.score > 0 ? "pending" : "none";
            return {
                score: q.score,
                time: q.time,
                isFirstSolve: q.isFirstSolve, // default; will update in first-solve assignment
                status: q.status,
            };
        });
        return {
            team_name: team.team_name,
            questions: questions,
            sum: team.sum,
            previousRank: 0,
            isMoving: false,
        };
    });

    // Determine the maximum number of questions across all teams
    // var maxQuestions = Math.max.apply(
    //     Math,
    //     teams.map(function (team) {
    //         return team.questions.length;
    //     })
    // );

    // For each question index q, check teams with score >= 100
    // and assign isFirstSolve based on the earliest (lowest) timestamp (i.e. submitted first)
    // for (var q = 0; q < maxQuestions; q++) {
    //     var earliestTime = Infinity; // start with Infinity
    //     var earliestTeamIndex = null;
    //     teams.forEach(function (team, index) {
    //         // Skip teams in the observe list
    //         if (observe.indexOf(team.team_name) !== -1) {
    //             return;
    //         }
    //         if (team.questions.length > q) {
    //             var question = team.questions[q];
    //             if (question.score >= 100 && question.time !== "") {
    //                 var timeVal;
    //                 if (typeof question.time === "number") {
    //                     timeVal = question.time;
    //                 } else if (typeof question.time === "string") {
    //                     timeVal = Number(question.time.trim());
    //                 }
    //                 if (!isNaN(timeVal) && timeVal < earliestTime) {
    //                     earliestTime = timeVal;
    //                     earliestTeamIndex = index;
    //                 }
    //             }
    //         }
    //     });
    // // Set isFirstSolve to true only for the team with the earliest (lowest) timestamp at index q
    // if (earliestTeamIndex !== null) {
    //     teams.forEach(function (team, index) {
    //         if (team.questions.length > q) {
    //             // Only update if team is not in the observe list.
    //             if (observe.indexOf(team.team_name) === -1) {
    //                 team.questions[q].isFirstSolve = index === earliestTeamIndex;
    //             }
    //         }
    //     });
    // }
    // }

    // Recalculate sum for each team
    // teams.forEach(function (team) {
    //     team.sum = team.questions.reduce(function (acc, q) {
    //         return acc + q.score;
    //     }, 0);
    // });

    console.log("Processed update:", JSON.stringify(teams, null, 2));

    // Create a unique file name using the current timestamp
    var uniqueFileName = "updates_" + Date.now() + ".json";
    var logFilePath = path.join(logDir, uniqueFileName);

    // Save the processed update to a new file
    fs.writeFile(logFilePath, JSON.stringify(teams, null, 2), function (err) {
        if (err) console.error("Error writing update to file:", err);
        else {
            console.log("Update saved to file:", logFilePath);
            // Clean the log folder to maintain a maximum of 300 files
            cleanLogFolder();
        }
    });

    // Broadcast the processed data through event "update-score"
    io.emit("update-score", teams);
    res.sendStatus(200);
});

// Start the server on port 4000
server.listen(4000, function () {
    console.log("WS server running on port 4000");
});