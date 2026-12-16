const UPLOAD_ERROR_MESSAGES = {
  UNSUPPORTED_FILE_TYPE: {
    title: "Unsupported file type",
    message: "This file type is not supported. Please select an allowed format.",
    action: "Choose a supported document, image, audio or video format.",
  },
  FILE_TOO_LARGE: {
    title: "File is too large",
    message: "File is too large. Please upload a smaller file.",
    action: "Choose a file smaller than 50 MB.",
  },
  EMPTY_FILE: {
    title: "Empty file",
    message: "The selected file is empty.",
    action: "Choose a file that contains data.",
  },
  INVALID_FILE_FORMAT: {
    title: "Invalid file format",
    message: "The file format could not be verified.",
    action: "Check that the file is valid and matches its extension.",
  },
  MALWARE_DETECTED: {
    title: "Security scan failed",
    message: "Upload rejected. The file failed the security scan.",
    action: "Do not retry this file. Only upload files you trust.",
  },
  MALWARE_SCANNER_UNAVAILABLE: {
    title: "Security scanner unavailable",
    message: "File security scanning is temporarily unavailable.",
    action: "Please try again later.",
  },
  STORAGE_UNAVAILABLE: {
    title: "Upload service unavailable",
    message: "Upload service is temporarily unavailable.",
    action: "Please try again later.",
  },
  UPLOAD_FAILED: {
    title: "Upload unsuccessful",
    message: "Something went wrong while uploading your file.",
    action: "Please try again. If the problem continues, contact support.",
  },
  INVALID_UPLOAD_REQUEST: {
    title: "Upload could not be processed",
    message: "The upload could not be processed.",
    action: "Check your selection and try again.",
  },
  NO_FILES_RECEIVED: {
    title: "No file selected",
    message: "Please select at least one file to upload.",
    action: "Choose a file and try again.",
  },
};

export function getUploadErrorDetails(code) {
  return UPLOAD_ERROR_MESSAGES[code] || UPLOAD_ERROR_MESSAGES.UPLOAD_FAILED;
}