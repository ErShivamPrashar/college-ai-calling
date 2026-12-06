
const CallLog = require("../models/CallLog");
const sheets = require("../config/googleSheets");

exports.optOutStudent = async (req, res) => {
  try {
    const { mobile } = req.body;

    if (!mobile) {
      return res.status(400).json({
        success: false,
        message: "Mobile number is required"
      });
    }

    const normalizedMobile = String(mobile).trim();

    // Update matching student records in MongoDB
    const result = await CallLog.updateMany(
      { mobile: normalizedMobile },
      {
        $set: {
          optOut: true,
          consent: false
        }
      }
    );

    // Update Google Sheet opt_out column
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      range: process.env.GOOGLE_SHEET_RANGE || "Sheet1!A:E"
    });

    const rows = response.data.values || [];
    const updates = [];

    rows.slice(1).forEach((row, index) => {
      const sheetMobile = String(row[1] || "").trim();

      if (sheetMobile === normalizedMobile) {
        const rowNumber = index + 2;

        updates.push({
          range: `Sheet1!D${rowNumber}:E${rowNumber}`,
          values: [["no", "yes"]]
        });
      }
    });

    if (updates.length > 0) {
      await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId: process.env.GOOGLE_SHEET_ID,
        requestBody: {
          valueInputOption: "USER_ENTERED",
          data: updates
        }
      });
    }

    return res.json({
      success: true,
      message: "Opt-out request processed successfully",
      updatedRecords: result.modifiedCount,
      sheetRecordsUpdated: updates.length
    });

  } catch (error) {
    console.error("Opt-out Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
