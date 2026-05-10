const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

// สร้าง Express app และ HTTP server
const app = express();
const server = http.createServer(app);

// สร้าง Socket.IO instance โดยกำหนด path เป็น "/socket.io"
const io = new Server(server, { path: "/socket.io" });

// Type definitions
type Question = {
  score: number;
  time: string;
  isFirstSolve: boolean;
  status: "correct" | "pending" | "incorrect" | "none";
};

type Team = {
  team_name: string;
  questions: Question[];
  sum: number;
  previousRank: number;
  isMoving: boolean;
};

type QuestionDataProps = {
  score: number;
  time: string;
};

type DataProps = {
  team_name: string;
  questions: QuestionDataProps[];
  sum: number;
};

// Socket.IO connection event
io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);
});

// ใช้ middleware express.json() เพื่อ parse JSON body
app.use(express.json());

// API สำหรับรับข้อมูลจาก Selenium ที่ส่งมาที่ endpoint /update
app.post("/update", (req, res) => {
  // รับข้อมูลที่ส่งมา ซึ่งคาดว่าจะเป็น array ของ DataProps
  const body: DataProps[] = req.body;
  console.log("Received data:", JSON.stringify(body));

  // แปลงข้อมูลจาก DataProps[] เป็น Team[]
  const teams: Team[] = body.map((team) => {
    const questions: Question[] = team.questions.map((q) => {
      const new_status: Question["status"] =
        q.score >= 100 ? "correct" : q.score > 0 ? "pending" : "none";
      return {
        score: q.score,
        time: q.time,
        isFirstSolve: false, // ค่าเริ่มต้น จะปรับในขั้นตอน first solve
        status: new_status,
      };
    });
    return {
      team_name: team.team_name,
      questions,
      sum: team.sum,
      previousRank: 0,
      isMoving: false,
    };
  });

  // ค้นหาจำนวนคำถามสูงสุดในทุกทีม เพื่อวนลูปตาม index
  const maxQuestions = Math.max(...teams.map((team) => team.questions.length));

  // สำหรับแต่ละ index (q) ของคำถามในทุกทีม
  // ตรวจสอบเฉพาะกรณีที่ score ≥ 100 แล้วหาทีมที่ทำได้เร็วที่สุด (first solve)
  for (let q = 0; q < maxQuestions; q++) {
    let earliestTime: Date | null = null;
    let earliestTeamIndex: number | null = null;

    teams.forEach((team, index) => {
      if (team.questions.length > q) {
        const question = team.questions[q];
        if (question.score >= 100 && question.time.trim() !== "") {
          // เปลี่ยน format เวลาจาก "2025-02-27 20:16:05" เป็น "2025-02-27T20:16:05"
          const parsedTime = question.time.replace(" ", "T");
          const timeVal = new Date(parsedTime);
          if (!earliestTime || timeVal < earliestTime) {
            earliestTime = timeVal;
            earliestTeamIndex = index;
          }
        }
      }
    });

    // กำหนด isFirstSolve เป็น true เฉพาะทีมที่มีเวลาที่เร็วที่สุดใน index นี้
    if (earliestTeamIndex !== null) {
      teams.forEach((team, index) => {
        if (team.questions.length > q) {
          team.questions[q].isFirstSolve = index === earliestTeamIndex;
        }
      });
    }
  }

  // คำนวณคะแนนรวมใหม่สำหรับแต่ละทีม (อัปเดตค่า sum)
  teams.forEach((team) => {
    team.sum = team.questions.reduce((acc, q) => acc + q.score, 0);
  });

  console.log("Processed update:", JSON.stringify(teams, null, 2));

  // ส่งข้อมูลที่ประมวลผลแล้วไป broadcast ผ่าน event "update-score"
  io.emit("update-score", teams);
  res.sendStatus(200);
});

// เริ่ม server ที่ port 4000
server.listen(4000, () => {
  console.log("WS server running on port 4000");
});
