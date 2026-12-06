
const sheets = require("../config/googleSheets");

exports.getStudents = async (req, res) => {
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      range: process.env.GOOGLE_SHEET_RANGE || "Sheet1!A:C"
    });

    const rows = response.data.values || [];

    if (rows.length < 2) {
      return res.json({
        success: true,
        total: 0,
        students: []
      });
    }

    const students = rows.slice(1).map((row, index) => ({
      rowNumber: index + 2,
      name: row[0] || "",
      mobile: String(row[1] || "").trim(),
      status: row[2] || "pending"
    }));

    res.json({
      success: true,
      total: students.length,
      students
    });

  } catch (error) {
    console.error("Google Sheets Error:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to read Google Sheet"
    });
  }
};



exports.updateStudentStatus = async (req, res) => {
  try {
    const { rowNumber, status } = req.body;

    const allowedStatuses = [
      "pending",
      "completed",
      "failed",
      "no_answer",
      "busy"
    ];

    if (!Number.isInteger(rowNumber) || rowNumber < 2) {
      return res.status(400).json({
        success: false,
        message: "Invalid row number"
      });
    }

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status"
      });
    }

    await sheets.spreadsheets.values.update({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      range: `Sheet1!C${rowNumber}`,
      valueInputOption: "RAW",
      requestBody: {
        values: [[status]]
      }
    });

    res.json({
      success: true,
      message: "Student status updated",
      rowNumber,
      status
    });

  } catch (error) {
    console.error("Status Update Error:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to update student status"
    });
  }
};

