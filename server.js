import express from 'express';
import mysql from 'mysql';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import path from 'path';
import nodemailer from 'nodemailer';
import session from 'express-session';
import { google } from 'googleapis';
import fs from 'fs';  // Add this import
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { mkdir } from 'fs/promises';
import { join } from 'path';
import { access, unlink } from 'fs/promises';
import { dirname } from 'path';
import { v4 as uuidv4 } from 'uuid';
import cron from 'node-cron';
import buildReviewerAckPdf from "./utills/reviewerPdf.js";
import "dotenv/config";
import PDFDocument from "pdfkit";



const router = express.Router(); // Initialize router






const app = express();
const salt = 10;



app.use(cors({
  origin: "http://172.18.2.39:3000",
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
app.options("*", cors());
app.use(express.json());
app.use(cookieParser());



// MySQL connection
const db = mysql.createConnection({
  host: 'mysql-db',
  user: 'sameera',
  password: 'abcd@1234',
  database: 'phddb'
});


app.use(session({
  secret: 'Changumitsw_213',
  resave: false,
  saveUninitialized: true,
  cookie: { secure: false }
}));

const verifyUser = (req, res, next) => {
  const token = req.cookies.token;
  if (!token) {
    return res.json({ Error: "You are not autyhenticated" });
  } else {
    jwt.verify(token, "jwt-secret-key", (err, decoded) => {
      if (err) {
        return res.json({ Error: "token is not correct" });
      } else {
        req.name = decoded.name;
        req.email = decoded.email;
        next();
      }
    })
  }
}



//Registration process authenticate function
app.get('/RegistrationProcess', verifyUser, (req, res) => {
  return res.json({ Status: "Success", name: req.name, email: req.email });


})

// Supervisor Home Route - Generate a new JWT token and return it
app.get('/SupervisorHome', verifyUser, (req, res) => {
  const authToken = jwt.sign({ name: req.name, email: req.email }, "jwt-secret-key", { expiresIn: '1h' });

  return res.json({
    Status: "Success",
    name: req.name,
    authToken: authToken
  });
});

//prporsal upload authentication function
app.get('/File_Upload', verifyUser, (req, res) => {
  return res.json({ Status: "Success", name: req.name, email: req.email });

})




db.connect((err) => {
  if (err) {
    console.error('Error connecting to MySQL: ', err);
    return;
  }
  console.log('Connected to MySQL database');
});

// Register a supervisor
app.post('/registration', (req, res) => {
  const { student_email, role, sup_name, sup_email, telNo, qualifications } = req.body;

  if (!student_email || !role || !sup_name || !sup_email || !telNo || !qualifications) {
    return res.status(400).json({ Error: 'All fields are required' });
  }

  const query = `
      INSERT INTO supervisors (student_email, role, sup_name, sup_email, telNo, qualifications)
      VALUES (?, ?, ?, ?, ?, ?)
    `;

  db.query(query, [student_email, role, sup_name, sup_email, telNo, qualifications], (err, result) => {
    if (err) {
      console.error('Error saving supervisor:', err);
      res.status(500).json({ Error: 'Failed to register supervisor' });
    } else {
      res.json({ Status: 'Registration Success' });
    }
  });
});






// Route for registration (StudentRegister)
app.post('/SuperRegister', (req, res) => {
  const sql = "INSERT INTO superregister (name, email, password) VALUES (?)";

  bcrypt.hash(req.body.password, salt, (err, hash) => {
    if (err) return res.json({ Error: "Error hashing password" });

    const values = [
      req.body.name,
      req.body.email,
      hash
    ];

    db.query(sql, [values], (err, result) => {
      if (err) {
        console.error("Error inserting data into database:", err);
        return res.json({ Error: "Error inserting data into database" });
      }
      return res.json({ Status: "Registration Success" });
    });
  });
});

// New route for login (StudentLogin)
app.post('/LoginAdmin', (req, res) => {
  const sql = "SELECT * FROM superregister WHERE email = ?"


  db.query(sql, [req.body.email], (err, data) => {
    if (err) return res.json({ Error: "Login Error in Server" });
    if (data.length > 0) {
      bcrypt.compare(req.body.password.toString(), data[0].password, (err, response) => {
        if (err) return res.json({ Error: "Password compare error" });
        if (response) {
          const email = data[0].email;
          const name = data[0].name;
          const token = jwt.sign({ name, email }, "jwt-secret-key", { expiresIn: '1h' });
          res.cookie('token', token)
          return res.json({ Status: "Success" });
        } else {
          return res.json({ Status: "Password not matched" });
        }
      });
    } else {
      return res.json({ Status: "No Email Existed" });
    }
  });
});

// New route for login (SuperLogin)
{/* app.post('/Login', (req, res) => {
  const sql = "SELECT * FROM superregister WHERE email = ?"

  db.query(sql, [req.body.email], (err, data) => {
      if (err) return res.json({ Error: "Login Error in Server" });
      if (data.length > 0) {
          bcrypt.compare(req.body.password.toString(), data[0].password, (err, response) => {
              if (err) return res.json({ Error: "Password compare error" });
              if (response) {
                  const name = data[0].name;
                  const isAdmin = data[0].email === 'bosmedicine@gmail.com'; // Replace with your admin email
                  
                  const token = jwt.sign(
                      { 
                          name,
                          isAdmin // Include admin status in token
                      },
                      "jwt-secret-key",
                      {expiresIn:'1d'}
                  );
                  
                  res.cookie('token', token);
                  return res.json({ 
                      Status: "Success",
                      isAdmin: isAdmin // Send admin status to frontend
                  });
              } else {
                  return res.json({ Status: "Password not matched" });
              }
          });
      } else {
          return res.json({ Status: "No Email Existed" });
      }
  });
});
*/}


// Route to fetch review report based on student email
app.post('/review_report', (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  try {
    const sql = 'SELECT rewFileLink FROM review_document WHERE stdMail = ?';
    db.query(sql, [email], (err, results) => {
      if (err) {
        console.error('Database query error:', err);
        return res.status(500).json({
          error: 'Failed to fetch review report',
          details: err.message
        });
      }

      if (results.length === 0) {
        return res.status(404).json({ error: 'No review report found for this email' });
      }

      // Send the review report link(s)
      res.json(results);
    });
  } catch (error) {
    console.error('Unexpected error:', error);
    res.status(500).json({
      error: 'An unexpected error occurred',
      details: error.message
    });
  }
});


// Route to fetch Approved report based on student email
app.post('/approved_report', (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  try {
    const sql = 'SELECT drive_view_link FROM approved_upload WHERE user_email = ?';
    db.query(sql, [email], (err, results) => {
      if (err) {
        console.error('Database query error:', err);
        return res.status(500).json({
          error: 'Failed to fetch review report',
          details: err.message
        });
      }

      if (results.length === 0) {
        return res.status(404).json({ error: 'No review report found for this email' });
      }

      // Send the review report link(s)
      res.json(results);
    });
  } catch (error) {
    console.error('Unexpected error:', error);
    res.status(500).json({
      error: 'An unexpected error occurred',
      details: error.message
    });
  }
});



// New route for login (StudentLogin)
app.post('/LoginStudent', (req, res) => {
  const sql = "SELECT * FROM studentregister WHERE email = ?"


  db.query(sql, [req.body.email], (err, data) => {
    if (err) return res.json({ Error: "Login Error in Server" });
    if (data.length > 0) {
      bcrypt.compare(req.body.password.toString(), data[0].password, (err, response) => {
        if (err) return res.json({ Error: "Password compare error" });
        if (response) {
          const email = data[0].email;
          const name = data[0].name;
          const token = jwt.sign({ name, email }, "jwt-secret-key", { expiresIn: '1d' });
          res.cookie('token', token)
          return res.json({ Status: "Success" });
        } else {
          return res.json({ Status: "Password not matched" });
        }
      });
    } else {
      return res.json({ Status: "No Email Existed" });
    }
  });
});





// Middleware
app.use(cookieParser());
app.use(session({
  secret: 'Changumitsw_213',
  resave: false,
  saveUninitialized: true,
  cookie: { secure: false, httpOnly: true }
}));

// Logout route
app.get('/logout', (req, res) => {
  try {
    // Check if session exists
    if (req.session) {
      req.session.destroy((err) => {
        if (err) {
          console.error('Error destroying session:', err);
          return res.status(500).json({ message: 'Could not log out' });
        }

        // Clear session cookie
        res.clearCookie('connect.sid', {
          path: '/',
          secure: false,
          httpOnly: true
        });

        // Send successful logout response
        res.status(200).json({ message: 'Logged out successfully' });
      });
    } else {
      res.status(200).json({ message: 'No active session' });
    }
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ message: 'Logout failed' });
  }
});


//file google drive uploads start///////////////////////////////////////////////////////////////





// Get current directory path
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Constants
const MAX_FILE_SIZE = 30 * 1024 * 1024; // 30MB
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
];

const DRIVE_FOLDER_ID = '1LKD9yU9f-TVx14WepJ9UDe-7fVz2qcbX';// proposal folder ID
const DRIVE_FOLDER_ID_REVIEW = '1b3nD52_wVy7NGXsvDCVKYVh838FLJR0J'; // reviews folder ID
const DRIVE_FOLDER_ID_CORRECTED = '1SDZuib1prl_J2LJLuy5YOK0KYOTMs1uG'; // corrected proposal folder ID
const DRIVE_FOLDER_ID_APPROVED = '1xFTjpfwtmZYchFJs939qLf79Skbgpe_p'; // review report folder ID
const DRIVE_FOLDER_ID_REVIEWED_PROPOSAL = '10VpanneGNxKIFKjUoCALrJl4XbiPLLLT'; // reviewed proposal folder ID
const DRIVE_FOLDER_ID_APPLICATION_FORM = '11KjXmKY5xhZ2IggFV4DkQBqXo_2JK5xN'; // application form folder ID

// Configure temp directory
const tempDir = join(__dirname, 'temp');

// Create temp directory synchronously if it doesn't exist
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir);
}

// Configure multer
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, tempDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1E9)}`;
    cb(null, `${file.fieldname}-${uniqueSuffix}${file.originalname}`);
  }
});

const fileFilter = (req, file, cb) => {
  if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(new Error('Only PDF files are allowed'), false);
    return;
  }
  cb(null, true);
};

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter
});

// Google Drive setup
const auth = new google.auth.GoogleAuth({
  keyFile: 'credentials.json',
  scopes: ['https://www.googleapis.com/auth/drive']
});

const drive = google.drive({ version: 'v3', auth });

// Helper function to clean up temp files
const cleanupTempFile = (filePath) => {
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
};

// Drive upload function
async function uploadToDrive(filePath, originalFilename, mimeType) {
  return uploadFileToDriveFolder(filePath, originalFilename, mimeType, DRIVE_FOLDER_ID);
}

// Drive upload function
async function uploadFileToDriveFolder(filePath, originalFilename, mimeType, folderId) {
  const fileMetadata = {
    name: originalFilename,
    parents: [folderId]
  };

  const media = {
    mimeType: mimeType,
    body: fs.createReadStream(filePath)
  };

  try {
    const response = await drive.files.create({
      requestBody: fileMetadata,
      media,
      fields: 'id, webViewLink'
    });

    if (!response?.data) throw new Error('Invalid response from Google Drive');

    await drive.permissions.create({
      fileId: response.data.id,
      requestBody: { role: 'reader', type: 'anyone' }
    });

    return response.data;
  } catch (error) {
    console.error('Drive upload error:', error);
    throw new Error(`Drive upload failed: ${error.message}`);
  }
}
// Review upload function

async function uploadApplicationFormToDrive(filePath, originalFilename, mimeType) {
  const fileMetadata = {
    name: originalFilename,
    parents: [DRIVE_FOLDER_ID_APPLICATION_FORM]
  };

  const media = {
    mimeType,
    body: fs.createReadStream(filePath)
  };

  try {
    const response = await drive.files.create({
      requestBody: fileMetadata,
      media,
      fields: 'id, webViewLink'
    });

    if (!response?.data) throw new Error('Invalid response from Google Drive');

    await drive.permissions.create({
      fileId: response.data.id,
      requestBody: { role: 'reader', type: 'anyone' }
    });

    return response.data;
  } catch (error) {
    console.error('Drive upload error:', error);
    throw new Error(`Drive upload failed: ${error.message}`);
  }
}


app.post('/RegisterStudentComp', upload.single('application_form'), async (req, res) => {
  let filePath = null;

  try {
    // 1) Validate file exists
    if (!req.file) {
      return res.status(400).json({ Error: "Application Form file is required" });
    }

    filePath = req.file.path;

    // 2) Upload to Google Drive
    const driveFile = await uploadApplicationFormToDrive(
      filePath,
      req.file.originalname,
      req.file.mimetype
    );

    // 3) Insert student into DB (now includes fgs_application_form)
    const sql = `
      INSERT INTO studentregister
      (name, email, title, address, telNo, field, password, fgs_application_form)
      VALUES (?)
    `;

    bcrypt.hash(req.body.password, salt, (err, hash) => {
      if (err) return res.json({ Error: "Error hashing password" });

      const values = [
        req.body.name,
        req.body.email,
        req.body.tittle,   // you use "tittle" in frontend
        req.body.address,
        req.body.telNo,
        req.body.field,
        hash,
        driveFile.webViewLink
      ];

      db.query(sql, [values], (err, result) => {
        if (err) {
          console.error("Error inserting data into database:", err);
          return res.json({ Error: "Error inserting data into database" });
        }

        // Insert a new news entry
        const newsSql = "INSERT INTO news (type, message, timestamp) VALUES (?, ?, ?)";
        const newsValues = [
          'Registration',
          `New student registered Name : ${req.body.name},Supervisor: ${req.body.supName}`,
          new Date()
        ];

        db.query(newsSql, newsValues, (newsErr) => {
          if (newsErr) console.error("Error adding news entry:", newsErr);
          else console.log("News entry added successfully");
        });

        // Email sending logic (UNCHANGED)
        const transporter = nodemailer.createTransport({
          service: 'gmail',
          host: "smtp.gmail.com",
          port: 587,
          secure: false,
          auth: {
            user: 'bosmedicine@gmail.com',
            pass: 'odnnjfkptgtacubi'
          },
          tls: {
            minVersion: "TLSv1.2",
          },
        });

        transporter.verify((err, success) => {
          if (err) console.error("❌ SMTP verify failed:", err);
          else console.log("✅ SMTP ready:", success);
        });

        const mailOptions = {
          from: 'bosmedicine@gmail.com',
          to: 'bosmedicine@gmail.com',
          subject: 'New Student Registration',
          text: `A new student has registered:\n
Name: ${req.body.name}
Email: ${req.body.email}
Telephone: ${req.body.telNo}
Field: ${req.body.field}
Application Form Link: ${driveFile.webViewLink}`
        };

        transporter.sendMail(mailOptions, (error, info) => {
          if (error) {
            console.error("Error sending email:", error);
            return res.json({ Error: "Error sending email notification" });
          }
          console.log("Email sent: " + info.response);
          return res.json({
            Status: "Registration Success and Email Sent",
            ApplicationFormLink: driveFile.webViewLink
          });
        });
      });
    });

  } catch (error) {
    console.error("RegisterStudentComp upload error:", error);
    return res.status(500).json({ Error: error.message || "Server error" });
  } finally {
    if (filePath) cleanupTempFile(filePath);
  }
});


app.post('/upload-reviewed-proposal', upload.single('file'), async (req, res) => {
  let filePath = null;

  try {
    if (!req.file) throw new Error('No file uploaded');

    filePath = req.file.path;

    const driveFile = await uploadFileToDriveFolder(
      filePath,
      req.file.originalname,
      req.file.mimetype,
      DRIVE_FOLDER_ID_REVIEWED_PROPOSAL
    );

    return res.json({
      Status: "Success",
      Message: "Reviewed proposal uploaded",
      DriveLink: driveFile.webViewLink
    });

  } catch (error) {
    console.error('Reviewed proposal upload error:', error);
    return res.status(500).json({ Status: "Error", Message: error.message || "Upload failed" });
  } finally {
    if (filePath) cleanupTempFile(filePath);
  }
});





async function uploadReviewToDrive(filePath, originalFilename) {
  const fileMetadata = {
    name: originalFilename,
    parents: [DRIVE_FOLDER_ID_REVIEW] // Make sure this ID is correct
  };




  const media = {
    mimeType: 'application/pdf',
    body: fs.createReadStream(filePath)
  };

  try {
    const response = await drive.files.create({
      requestBody: fileMetadata,  // Changed from resource to requestBody
      media: media,
      fields: 'id, webViewLink'
    });



    // Check if response exists and has data
    if (!response || !response.data) {
      throw new Error('Invalid response from Google Drive');
    }

    // Set file permissions to anyone with the link can view
    await drive.permissions.create({
      fileId: response.data.id,
      requestBody: {
        role: 'reader',
        type: 'anyone'
      }
    });

    return response.data;
  } catch (error) {
    console.error('Drive upload error:', error);
    throw new Error(`Drive upload failed: ${error.message}`);
  }
}

//Drive upload function corrected proposal 
async function uploadCorrectedToDrive(filePath, originalFilename) {
  const fileMetadata = {
    name: originalFilename,
    parents: [DRIVE_FOLDER_ID_CORRECTED] // Make sure this ID is correct
  };





  const media = {
    mimeType: 'application/pdf',
    body: fs.createReadStream(filePath)
  };

  try {
    const response = await drive.files.create({
      requestBody: fileMetadata,  // Changed from resource to requestBody
      media: media,
      fields: 'id, webViewLink'
    });



    // Check if response exists and has data
    if (!response || !response.data) {
      throw new Error('Invalid response from Google Drive');
    }

    // Set file permissions to anyone with the link can view
    await drive.permissions.create({
      fileId: response.data.id,
      requestBody: {
        role: 'reader',
        type: 'anyone'
      }
    });

    return response.data;
  } catch (error) {
    console.error('Drive upload error:', error);
    throw new Error(`Drive upload failed: ${error.message}`);
  }
}


//Drive upload function Approved proposal 
async function uploadApprovedToDrive(filePath, originalFilename) {
  const fileMetadata = {
    name: originalFilename,
    parents: [DRIVE_FOLDER_ID_APPROVED] // Make sure this ID is correct
  };





  const media = {
    mimeType: 'application/pdf',
    body: fs.createReadStream(filePath)
  };

  try {
    const response = await drive.files.create({
      requestBody: fileMetadata,  // Changed from resource to requestBody
      media: media,
      fields: 'id, webViewLink'
    });



    // Check if response exists and has data
    if (!response || !response.data) {
      throw new Error('Invalid response from Google Drive');
    }

    // Set file permissions to anyone with the link can view
    await drive.permissions.create({
      fileId: response.data.id,
      requestBody: {
        role: 'reader',
        type: 'anyone'
      }
    });

    return response.data;
  } catch (error) {
    console.error('Drive upload error:', error);
    throw new Error(`Drive upload failed: ${error.message}`);
  }
}


// Upload endpoint
app.post('/File_Upload', upload.single('pdf'), async (req, res) => {
  let filePath = null;

  try {
    if (!req.file) {
      throw new Error('No file uploaded');
    }

    if (!req.body.email) {
      throw new Error('Email is required');
    }

    filePath = req.file.path;

    // Upload to Drive with better error handling
    let driveFile;
    try {
      driveFile = await uploadToDrive(filePath, req.file.originalname);
    } catch (driveError) {
      console.error('Drive upload error details:', driveError);
      throw new Error('Failed to upload file to Google Drive');
    }

    // Database save
    try {
      const query = `
  INSERT INTO proposal_upload (
    file_name,
    drive_file_id,
    drive_view_link,
    user_email,
    upload_date,
    status
  ) VALUES (?, ?, ?, ?, NOW(), 'PENDING')
`;

      db.query(query, [
        req.file.originalname,
        driveFile.id,
        driveFile.webViewLink,
        req.body.email
      ]
      );
    } catch (dbError) {
      console.error('Database error:', dbError);
      throw new Error('Failed to save file information to database');
    }

    res.json({
      Status: "Success",
      Message: "File uploaded successfully",
      DriveLink: driveFile.webViewLink
    });

  } catch (error) {
    console.error('Upload error:', error);

    const errorResponse = {
      Status: "Error",
      Message: error.message || "Failed to upload file"
    };

    if (error.code === 'LIMIT_FILE_SIZE') {
      errorResponse.Message = "File size exceeds 10MB limit";
      res.status(400).json(errorResponse);
      return;
    }

    res.status(500).json(errorResponse);

  } finally {
    if (filePath) {
      await cleanupTempFile(filePath);
    }
  }
});

// Review Upload Endpoint
app.post('/Review_Document_Upload', upload.single('pdf'), async (req, res) => {
  let filePath = null;

  try {
    if (!req.file) {
      throw new Error('No file uploaded');
    }

    if (!req.body.email) {
      throw new Error('Email is required');
    }

    filePath = req.file.path;

    // Upload to Review Folder
    let driveFile;
    try {
      driveFile = await uploadReviewToDrive(filePath, req.file.originalname);
    } catch (driveError) {
      console.error('Review Drive upload error details:', driveError);
      throw new Error('Failed to upload review to Google Drive');
    }

    // Save Review Info to Database
    try {
      const query = `
        INSERT INTO review_document (
          stdMail,
          rewFileId,
          rewFileLink,
          date
          
        ) VALUES ( ?,?, ?, NOW())
      `;

      db.query(query, [
        req.body.email,
        driveFile.id,
        driveFile.webViewLink,

      ]);
    } catch (dbError) {
      console.error('Database error:', dbError);
      throw new Error('Failed to save review information to database');
    }

    res.json({
      Status: "Success",
      Message: "Review uploaded successfully",
      DriveLink: driveFile.webViewLink
    });

  } catch (error) {
    console.error('Review Upload Error:', error);
    res.status(500).json({
      Status: "Error",
      Message: error.message || "Failed to upload review"
    });
  } finally {
    if (filePath) {
      await cleanupTempFile(filePath);
    }
  }
});

// Corrected Proposal Upload Endpoint
app.post('/Corrected_Proposal_upload', upload.single('pdf'), async (req, res) => {
  let filePath = null;

  try {
    if (!req.file) {
      throw new Error('No file uploaded');
    }

    if (!req.body.email) {
      throw new Error('Email is required');
    }

    filePath = req.file.path;

    // Upload to Drive with better error handling
    let driveFile;
    try {
      driveFile = await uploadCorrectedToDrive(filePath, req.file.originalname);
    } catch (driveError) {
      console.error('Drive upload error details:', driveError);
      throw new Error('Failed to upload file to Google Drive');
    }

    // Database save
    try {
      const query = `
  INSERT INTO corrected_upload (
    file_name,
    drive_file_id,
    drive_view_link,
    user_email,
    upload_date,
    status
  ) VALUES (?, ?, ?, ?, NOW(), 'PENDING')
`;

      db.query(query, [
        req.file.originalname,
        driveFile.id,
        driveFile.webViewLink,
        req.body.email
      ]
      );
    } catch (dbError) {
      console.error('Database error:', dbError);
      throw new Error('Failed to save file information to database');
    }

    res.json({
      Status: "Success",
      Message: "File uploaded successfully",
      DriveLink: driveFile.webViewLink
    });

  } catch (error) {
    console.error('Upload error:', error);

    const errorResponse = {
      Status: "Error",
      Message: error.message || "Failed to upload file"
    };

    if (error.code === 'LIMIT_FILE_SIZE') {
      errorResponse.Message = "File size exceeds 10MB limit";
      res.status(400).json(errorResponse);
      return;
    }

    res.status(500).json(errorResponse);

  } finally {
    if (filePath) {
      await cleanupTempFile(filePath);
    }
  }
});


// Approved Proposal Upload Endpoint
app.post('/Approved_Prop_upload', upload.single('pdf'), async (req, res) => {
  let filePath = null;

  try {
    if (!req.file) {
      throw new Error('No file uploaded');
    }

    if (!req.body.email) {
      throw new Error('Email is required');
    }

    filePath = req.file.path;

    // Upload to Drive with better error handling
    let driveFile;
    try {
      driveFile = await uploadApprovedToDrive(filePath, req.file.originalname);
    } catch (driveError) {
      console.error('Drive upload error details:', driveError);
      throw new Error('Failed to upload file to Google Drive');
    }

    // Database save
    try {
      const query = `
  INSERT INTO approved_upload (
    file_name,
    drive_file_id,
    drive_view_link,
    user_email,
    upload_date,
    status
  ) VALUES (?, ?, ?, ?, NOW(), 'PENDING')
`;

      db.query(query, [
        req.file.originalname,
        driveFile.id,
        driveFile.webViewLink,
        req.body.email
      ]
      );
    } catch (dbError) {
      console.error('Database error:', dbError);
      throw new Error('Failed to save file information to database');
    }

    res.json({
      Status: "Success",
      Message: "File uploaded successfully",
      DriveLink: driveFile.webViewLink
    });

  } catch (error) {
    console.error('Upload error:', error);

    const errorResponse = {
      Status: "Error",
      Message: error.message || "Failed to upload file"
    };

    if (error.code === 'LIMIT_FILE_SIZE') {
      errorResponse.Message = "File size exceeds 10MB limit";
      res.status(400).json(errorResponse);
      return;
    }

    res.status(500).json(errorResponse);

  } finally {
    if (filePath) {
      await cleanupTempFile(filePath);
    }
  }
});





//Drive upload End










// Authentication Check Route
app.get('/File_Upload', verifyUser, (req, res) => {
  // Return user details for authentication
  res.json({
    Status: "Success",
    name: req.session.name, // Assuming you store name in session
    email: req.email
  });
});


// Authentication Check Route
app.get('/Corrected_Proposal_upload', verifyUser, (req, res) => {
  // Return user details for authentication
  res.json({
    Status: "Success",
    name: req.session.name, // Assuming you store name in session
    email: req.email
  });
});




app.get('/students', (req, res) => {
  try {
    const sql = 'SELECT * FROM studentregister LEFT JOIN proposal ON studentregister.email = proposal.email LEFT JOIN supervisors ON studentregister.email = supervisors.student_email';

    db.query(sql, (err, results) => {
      if (err) {
        console.error('Error fetching students:', err);
        return res.status(500).json({
          error: 'An error occurred while fetching reviewers',
          details: err.message
        });
      }

      // Send the reviewers as a JSON response
      res.json(results);
    });
  } catch (error) {
    console.error('Unexpected error:', error);
    res.status(500).json({
      error: 'An unexpected error occurred',
      details: error.message
    });
  }
});





// Route for registration (StudentRegister)
app.post("/AdminHome", (req, res) => {
  const sql =
    "INSERT INTO reviewers (rew_name, rew_email, telNo, address, field) VALUES (?)";

  const values = [
    req.body.rew_name,
    req.body.rew_email,
    req.body.telNo,
    req.body.address,
    req.body.field,
  ];

  db.query(sql, [values], async (err, result) => {
    if (err) {
      if (err.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
          Error: "This email is already registered as a reviewer.",
        });
      }

      console.error("DB insert error:", err);
      return res.status(500).json({ Error: "Database error" });
    }

    // ✅ ONLY EMAIL LOGIC (YOUR WAY)
    try {
      const pdfBuffer = await buildReviewerAckPdf({
        rew_name: req.body.rew_name,
        field: req.body.field,
      });

      const transporter = nodemailer.createTransport({
        service: "gmail",
        host: "smtp.gmail.com",
        port: 587,
        secure: false,
        auth: {
          user: "bosmedicine@gmail.com",
          pass: "odnnjfkptgtacubi", // app password
        },
      });

      await transporter.sendMail({
        from: "bosmedicine@gmail.com",
        to: req.body.rew_email,
        subject: "Reviewer Registration Acknowledgement",
        text: `Dear ${req.body.rew_name},

You have been successfully registered as a Reviewer.

Please find the acknowledgement letter attached.

BOS Medicine`,
        attachments: [
          {
            filename: "Reviewer_Acknowledgement.pdf",
            content: pdfBuffer, // ✅ Buffer
            contentType: "application/pdf",
          },
        ],
      });

      console.log(" Reviewer email sent");
    } catch (e) {
      console.error("Email/PDF error:", e);
    }

    return res.json({ Status: "Registration Success" });
  });
});







//  Update reviewer details
app.put('/api/reviewers/:id', (req, res) => {
  const reviewerId = req.params.id;

  const {
    rew_name,
    rew_email,
    telNo,
    address,
    field
  } = req.body;

  const sql = `
    UPDATE reviewers
    SET 
      rew_name = ?,
      rew_email = ?,
      telNo = ?,
      address = ?,
      field = ?
    WHERE rew_id = ?
  `;

  const values = [
    rew_name,
    rew_email,
    telNo,
    address,
    field,
    reviewerId
  ];

  db.query(sql, values, (err, result) => {
    if (err) {
      console.error("Error updating reviewer:", err);
      return res.status(500).json({ Error: "Error updating reviewer" });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ Error: "Reviewer not found" });
    }

    return res.json({ Status: "Update Success" });
  });
});

// Delete reviewer
app.delete('/api/reviewers/:id', (req, res) => {
  const reviewerId = req.params.id;

  const sql = "DELETE FROM reviewers WHERE rew_id = ?";

  db.query(sql, [reviewerId], (err, result) => {
    if (err) {
      console.error("Error deleting reviewer:", err);
      return res.status(500).json({ Error: "Error deleting reviewer" });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ Error: "Reviewer not found" });
    }

    return res.json({ Status: "Delete Success" });
  });
});


// Route to get student details by name 
app.get('/students/id/:studentId', (req, res) => {
  const studentId = req.params.studentId;
  const query = 'SELECT s.student_id AS studentId,s.name AS studentName,s.telNo AS tel,s.email AS studentEmail,s.fgs_application_form AS applicationFormLink, p.drive_view_link AS proposalLink,p.drive_file_id AS proposalId, p.file_name AS proposalTitle, pr.feedback_link AS reviewReportA, cu.* FROM studentregister s LEFT JOIN proposal_upload p ON s.email= p.user_email LEFT JOIN corrected_upload cu ON s.email = cu.user_email LEFT JOIN review_document rd ON s.email = rd.stdMail LEFT JOIN proposal_reviews pr ON s.email = pr.student_email WHERE s.student_id = ?';

  db.query(query, [studentId], (err, results) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(results);
  });
});

// Modified reviewers endpoint to include email
app.get('/reviewers', (req, res) => {
  try {
    const sql = 'SELECT rew_id AS id, rew_name AS name, rew_email AS email FROM reviewers ORDER BY rew_name ASC';

    db.query(sql, (err, results) => {
      if (err) {
        console.error('Error fetching reviewers:', err);
        return res.status(500).json({
          error: 'An error occurred while fetching reviewers',
          details: err.message
        });
      }
      res.json(results);
    });
  } catch (error) {
    console.error('Unexpected error:', error);
    res.status(500).json({
      error: 'An unexpected error occurred',
      details: error.message
    });
  }
});

// API Endpoint to Get Reviewers
app.get("/api/reviewers", (req, res) => {
  const query = "SELECT * FROM reviewers";
  db.query(query, (err, results) => {
    if (err) {
      console.error("Error fetching reviewers: ", err);
      return res.status(500).json({ error: "Internal Server Error" });
    }
    res.json(results);
  });
});

app.post('/send-proposal', async (req, res) => {
  try {
    const { reviewerEmails, studentName, studentEmail, proposalLink, evaluationFormLink } = req.body;
    const normalizedReviewerEmails = Array.isArray(reviewerEmails)
      ? reviewerEmails
        .map((email) => String(email || "").trim().toLowerCase())
        .filter(Boolean)
      : [];

    console.log("reviewerEmails:", normalizedReviewerEmails);

    if (
      normalizedReviewerEmails.length !== 2 ||
      !studentName || !studentEmail || !proposalLink || !evaluationFormLink
    ) {
      return res.status(400).json({ error: 'Missing required fields (need 2 reviewerEmails)' });
    }

    if (new Set(normalizedReviewerEmails).size !== 2) {
      return res.status(400).json({ error: 'Please select two different reviewers' });
    }

    const insertAssignmentSql = `
      INSERT INTO proposal_reviews
      (reviewer_email, student_email, proposal_link, assignment_date, status)
      VALUES
      (?, ?, ?, NOW(), 'PENDING'),
      (?, ?, ?, NOW(), 'PENDING')
    `;

    const insertValues = [
      normalizedReviewerEmails[0],
      studentEmail,
      proposalLink,
      normalizedReviewerEmails[1],
      studentEmail,
      proposalLink
    ];

    const insertResult = await new Promise((resolve, reject) => {
      db.query(insertAssignmentSql, insertValues, (err, result) => {
        if (err) {
          console.error('Error saving reviewer assignments:', err);
          reject(err);
          return;
        }

        resolve(result);
      });
    });

    const insertedAssignments = normalizedReviewerEmails.map((email, index) => ({
      reviewerEmail: email,
      reviewId: Number(index) === 0 ? Number(insertResult.insertId) : Number(insertResult.insertId) + 1,
    }));

    const normalizedFormBaseUrl = String(evaluationFormLink).split('?')[0];

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: 'bosmedicine@gmail.com',
        pass: 'odnnjfkptgtacubi'
      }
    });

    console.log("mail user:", transporter.options.auth.user);

    await Promise.all(
      insertedAssignments.map(({ reviewerEmail, reviewId }) =>
        transporter.sendMail({
          from: '"PhD Administration Team" <bosmedicine@gmail.com>',
          to: reviewerEmail,
          subject: 'New Proposal for Review',
          text: `
Dear Reviewer,

You have been assigned to review a new PhD proposal.

Student Details:
- Name: ${studentName}
- Email: ${studentEmail}

You can access the proposal using the following link:
${proposalLink}

Please review the proposal and provide your feedback using the following link:
${normalizedFormBaseUrl}?reviewId=${reviewId}

Best regards,
PhD Administration Team
      `
        })
      )
    );

    res.json({
      status: 'Success',
      message: 'Proposal sent to two reviewers successfully'
    });

  } catch (error) {
    console.error('Error sending proposal FULL:', error);
    res.status(500).json({
      error: 'Failed to send proposal',
      details: error?.sqlMessage || error?.message || error,
    });
  }
});

app.get('/proposal-review/:reviewId', (req, res) => {
  const reviewId = Number(req.params.reviewId);

  if (!Number.isInteger(reviewId) || reviewId <= 0) {
    return res.status(400).json({ error: 'Invalid review ID' });
  }

  const sql = `
    SELECT review_id, reviewer_email, student_email, proposal_link, status
    FROM proposal_reviews
    WHERE review_id = ?
    LIMIT 1
  `;

  db.query(sql, [reviewId], (err, results) => {
    if (err) {
      console.error('Error fetching proposal review:', err);
      return res.status(500).json({
        error: 'Failed to fetch proposal review',
        details: err.message
      });
    }

    if (results.length === 0) {
      return res.status(404).json({ error: 'Proposal review not found' });
    }

    return res.json(results[0]);
  });
});



// New endpoint to send corrected proposal to reviewer
app.post('/send-corrected-proposal', async (req, res) => {
  try {
    const { reviewerEmail, studentName, studentEmail, drive_view_link } = req.body;

    if (!reviewerEmail || !studentName || !studentEmail || !drive_view_link) {
      return res.status(400).json({
        error: 'Missing required fields'
      });
    }

    // Create email transporter (reusing your existing configuration)
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: {
        user: 'bosmedicine@gmail.com', // Replace with your email
        pass: 'odnnjfkptgtacubi' // Replace with your app password
      }
    });

    // Email content
    const mailOptions = {
      from: '"PhD Administration Team" bosmedicine@gmail.com',
      to: reviewerEmail,
      subject: 'The Corrected Proposal for Review',
      text: `
Dear Reviewer,

You have been assigned to review This Corrected PhD proposal.

Student Details:
- Name: ${studentName}
- Email: ${studentEmail}

You can access the proposal using the following link:
${drive_view_link}

Please review thi proposal and provide your feedback.

Best regards,
PhD Administration Team
          `
    };

    // Send email
    await transporter.sendMail(mailOptions);

    // Update database to track the assignment
    const sql = `
              INSERT INTO corrected_proposal_reviews 
          (reviewer_email, student_email, corrected_proposal_link, assignment_date, status) 
          VALUES (?, ?, ?, NOW(), 'PENDING')
      `;


    db.query(sql, [reviewerEmail, studentEmail, drive_view_link], (err, result) => {
      if (err) {
        console.error('Error updating database:', err);
        return res.status(500).json({
          error: 'Failed to update database',
          details: err.message
        });
      }

      res.json({
        status: 'Success',
        message: 'Proposal sent to reviewer successfully'
      });
    });

  } catch (error) {
    console.error('Error sending proposal:', error);
    res.status(500).json({
      error: 'Failed to send proposal',
      details: error.message
    });
  }
});


// Email sending logic
const transporter = nodemailer.createTransport({
  service: 'gmail', // Or your preferred email service
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  auth: {
    user: 'bosmedicine@gmail.com', // Replace with your email
    pass: 'odnnjfkptgtacubi' // Replace with your email password or app password
  }
});

// Function to send emails
async function sendEmail(to, subject, text, html) {
  const mailOptions = {
    from: '"PhD Administration Team" bosmedicine@gmail.com', // Your email address
    to,
    subject,
    text,
    html
  };

  return transporter.sendMail(mailOptions);
}



// Endpoint to store evaluation form data
app.post('/submit-evaluation', (req, res) => {

  try {
    const reportId = uuidv4();
    const reviewId = Number(req.body.reviewId);
    const sql = `
      INSERT INTO evaluations (
        reportId, student_email, reviewer_email, candidate_name, degree_request,
        title, title_comments, justification_comments, literature_review_comments, 
        methodology_comments, contribution_comments, formatting_comments, total_score, reviewed_proposal, 
        recommend_without_revision, recommend, reject, revision_comments, rejection_reasons, 
        reviewer_name, reviewer_address, review_date, additional_comments
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

    const values = [
      reportId,
      req.body.studentEmail,
      req.body.reviewerEmail,
      req.body.candidateName,
      req.body.degreeRequest,
      req.body.title,
      req.body.titleComments,
      req.body.justificationComments,
      req.body.literatureReviewComments,
      req.body.methodologyComments,
      req.body.contributionComments,
      req.body.formattingComments,
      req.body.totalScore,
      req.body.reviewed_proposal || null,
      req.body.recommendWithoutRevision || null,
      req.body.recommend || null,
      req.body.reject || null,
      req.body.revisionComments,
      req.body.rejectionReasons,
      req.body.reviewerName,
      req.body.reviewerAddress,
      req.body.reviewDate,
      req.body.additionalComments,
    ];

    console.log("PLACEHOLDERS:", (sql.match(/\?/g) || []).length);
    console.log("VALUES LEN:", values.length);

    db.query(sql, values, async (err, result) => {
      if (err) {
        console.error("SUBMIT EVAL DB ERROR:", err);
        return res.status(500).json({
          Status: "Error",
          Code: err.code,
          Message: err.sqlMessage || err.message,
          Sql: err.sql
        });
      }


      const reportUrl = `http://172.18.2.39:3000/evaluation-report/${reportId}`;
      const reportUrlstudent = `http://172.18.2.39:3000/evaluation-report-student/${reportId}`;

      const updateStatusSQL = `
      UPDATE proposal_reviews 
      SET status = 'COMPLETED', feedback_date = NOW(), feedback_link = ? , feedback_link_student = ?
      WHERE review_id = ?`;

      const updateStatusParams = Number.isInteger(reviewId) && reviewId > 0
        ? [reportUrl, reportUrlstudent, reviewId]
        : [reportUrl, reportUrlstudent, req.body.studentEmail, req.body.reviewerEmail];

      const fallbackUpdateStatusSQL = `
      UPDATE proposal_reviews 
      SET status = 'COMPLETED', feedback_date = NOW(), feedback_link = ? , feedback_link_student = ?
      WHERE student_email = ? AND reviewer_email = ?`;

      db.query(
        Number.isInteger(reviewId) && reviewId > 0 ? updateStatusSQL : fallbackUpdateStatusSQL,
        updateStatusParams,
        (updateErr, updateResult) => {
          if (updateErr) {
            console.error('Error updating proposal_reviews status:', updateErr);
            return res.status(500).json({ Error: 'Evaluation saved, but error updating review status.' });
          }

          console.log('Proposal review status and feedback link updated successfully.');
        });


      // Send emails
      try {
        const studentEmail = req.body.studentEmail;
        const reviewerEmail = req.body.reviewerEmail;
        const adminEmail = 'bosmedicine@gmail.com';

        await Promise.all([
          sendEmail(studentEmail, 'Your Evaluation Report',
            `Dear Student,\n\nYour evaluation report has been submitted. View your report here: ${reportUrlstudent}\n\n`,
            `<p>Dear Student,</p><p>Your evaluation report has been submitted. <a href="${reportUrlstudent}">View your report here</a>.</p>`
          ),
          sendEmail(reviewerEmail, 'Evaluation Report Submitted',
            `Dear Reviewer,\n\nYour evaluation report has been submitted. View the report here: ${reportUrl}\n\n`,
            `<p>Dear Reviewer,</p><p>Your evaluation report has been submitted. <a href="${reportUrl}">View the report here</a>.</p>`
          ),
          sendEmail(adminEmail, 'New Evaluation Report Submitted',
            `Dear Admin,\n\nA new evaluation report has been submitted. View the report here: ${reportUrl}\n\n`,
            `<p>Dear Admin,</p><p>A new evaluation report has been submitted. <a href="${reportUrl}">View the report here</a>.</p>`
          ),
        ]);

        res.status(200).json({ message: 'Evaluation submitted successfully!', reportUrl });
      } catch (emailError) {
        console.error('Error sending emails:', emailError);
        res.status(500).json({ Error: 'Evaluation saved, but error sending notification emails.' });
      }
    });

  } catch (error) {
    console.error('Server Error:', error);
    res.status(500).json({ Error: 'Internal server error.' });
  }
});

app.get('/get-evaluation/:reportId', (req, res) => {
  const { reportId } = req.params; // Get reportId from URL params

  console.log("Received Request for Report ID:", reportId);

  const sql = `SELECT * FROM evaluations WHERE reportId = ?`; // Query using reportId
  db.query(sql, [reportId], (err, result) => {
    if (err) {
      console.error('Error fetching evaluation data:', err);
      return res.status(500).json({ Error: 'Error fetching evaluation data from the database.' });
    }
    if (result.length === 0) {
      console.log("No evaluation data found.");
      return res.status(404).json({ Error: 'No evaluation data found.' });
    }
    console.log("Evaluation Data Fetched Successfully:", result[0]);
    res.status(200).json(result[0]); // Return the first result (assuming reportId is unique)
  });
});

// Fetch the latest news items
app.get('/news', (req, res) => {
  const sql = "SELECT * FROM news ORDER BY timestamp DESC";

  db.query(sql, (err, results) => {
    if (err) {
      console.error("Error fetching news:", err);
      return res.status(500).json({ error: "Failed to fetch news" });
    }

    res.json(results);
  });
});

// Add a new news item (used internally when an event occurs)
app.post('/news', (req, res) => {
  const { type, message } = req.body;

  if (!type || !message) {
    return res.status(400).json({ error: "Type and message are required" });
  }

  const sql = "INSERT INTO news (type, message, timestamp) VALUES (?, ?, ?)";
  const values = [type, message, new Date()];

  db.query(sql, values, (err, result) => {
    if (err) {
      console.error("Error inserting news:", err);
      return res.status(500).json({ error: "Failed to add news" });
    }

    res.json({ status: "News added successfully" });
  });
});

// Delete a news item by ID
app.delete('/news/:id', (req, res) => {
  const { id } = req.params;

  const sql = "DELETE FROM news WHERE id = ?";

  db.query(sql, [id], (err, result) => {
    if (err) {
      console.error("Error deleting news:", err);
      return res.status(500).json({ error: "Failed to delete news" });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "News item not found" });
    }

    res.json({ status: "News deleted successfully" });
  });
});


// Function to send reminder emails
const sendReminderEmails = async () => {
  try {
    console.log("Checking for pending proposals that need reminders...");

    // Query to find pending proposals that are older than 3 weeks
    const sql = `
          SELECT review_id, reviewer_email, student_email, proposal_link
          FROM proposal_reviews 
          WHERE status = 'PENDING' 
          AND assignment_date <= NOW() - INTERVAL 21 DAY
      `;

    db.query(sql, async (err, results) => {
      if (err) {
        console.error("Error fetching pending proposals:", err);
        return;
      }

      if (results.length === 0) {
        console.log("No pending proposals requiring reminders.");
        return;
      }

      // Create email transporter
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        host: "smtp.gmail.com",
        port: 587,
        secure: false,
        auth: {
          user: 'bosmedicine@gmail.com', // Your email
          pass: 'odnnjfkptgtacubi' // Your app password (ensure it's secure!)
        },
        tls: {
          minVersion: "TLSv1.2",
        },

      });

      // Send reminder emails
      for (const row of results) {
        const { review_id, reviewer_email, student_email, proposal_link } = row;
        const evaluationFormLink = `http://172.18.2.39:3000/EvaluationForm?reviewId=${review_id}`;

        const mailOptions = {
          from: 'bosmedicine@gmail.com',
          to: reviewer_email,
          subject: 'Reminder: Pending Proposal Review',
          text: `
Dear Reviewer,

This is a friendly reminder that you have a pending PhD proposal review.

Student Email: ${student_email}

Please review the proposal using the following link:
${proposal_link}

You can submit your evaluation using this form:
${evaluationFormLink}

Your timely feedback is highly appreciated.

Best regards,  
PhD Administration Team
                  `
        };

        try {
          await transporter.sendMail(mailOptions);
          console.log(`Reminder email sent to ${reviewer_email}`);
        } catch (error) {
          console.error(`Failed to send email to ${reviewer_email}:`, error);
        }
      }
    });
  } catch (error) {
    console.error("Error in reminder email function:", error);
  }
};

// Schedule the reminder job to run daily at 9 AM
cron.schedule('0 9 * * *', () => {
  console.log("Running scheduled reminder job...");
  sendReminderEmails();
}, {
  scheduled: true,
  timezone: "Asia/Colombo" // Adjust based on your timezone
});


// Fetch supervisors for a specific student
app.get('/supervisors/:studentEmail', (req, res) => {
  const { studentEmail } = req.params;
  const query = `SELECT id ,sup_name, sup_email, role, qualifications, telNo FROM supervisors WHERE student_email = ?`;

  db.query(query, [studentEmail], (err, results) => {
    if (err) {
      console.error('Error fetching supervisors:', err);
      return res.status(500).json({ error: 'Failed to fetch supervisors' });
    }
    if (results.length === 0) {
      return res.status(404).json({ error: 'No supervisors found for this student' });
    }
    res.json(results);
  });
});




// Backend - Express route handler
app.post('/review', async (req, res) => {
  const { email } = req.body;

  console.log("Received request for review report with email:", email);

  if (!email) {
    console.log("Error: No email provided");
    return res.status(400).json({ error: 'Student email is required' });
  }

  try {
    const query = `
      SELECT feedback_link_student 
      FROM proposal_reviews 
      WHERE student_email = ? AND status = 'COMPLETED'
    `;

    // Convert callback-based query to Promise
    const result = await new Promise((resolve, reject) => {
      db.query(query, [email], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    console.log("Query Result:", result);

    if (result.length > 0 && result[0].feedback_link_student) {
      console.log("Sending review report link:", result[0].feedback_link_student);
      res.json({ feedback_link_student: result[0].feedback_link_student });
    } else {
      console.log("No review report found for:", email);
      res.status(404).json({ message: 'No review report available for your email.' });
    }
  } catch (err) {
    console.error('Database query error:', err);
    res.status(500).json({ error: 'Database query failed', details: err.message });
  }
});

// Server listening
app.listen(5000, () => {
  console.log("Running on port 5000...");
});
