// Get current directory path
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Constants
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_MIME_TYPES = ['application/pdf'];
const DRIVE_FOLDER_ID = '14T_4y6ZZCUpt7_ZnIfIIwRQ0reUJ0ox-';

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
async function uploadToDrive(filePath, originalFilename) {
  const fileMetadata = {
    name: originalFilename,
    parents: [DRIVE_FOLDER_ID] // Make sure this ID is correct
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
