# Private support-file storage

DigiMart stores support attachments outside the public web root. Uploads are:

- limited to 10 MB;
- restricted to JPEG, PNG, WebP, PDF and plain text MIME types;
- scanned before storage;
- named with a random UUID;
- protected by authenticated ticket ownership checks;
- recorded with a SHA-256 checksum and scan status.

Set `PRIVATE_FILE_STORAGE_ROOT` to a private persistent directory. The directory must not be served by Express or a public static file server.

## Malware scanning

Configure a ClamAV daemon for production:

```env
CLAMAV_HOST=127.0.0.1
CLAMAV_PORT=3310
```

Production uploads fail closed when `CLAMAV_HOST` is not configured. Development and test environments use the basic EICAR-signature and availability checks for local testing; they do not replace a production ClamAV deployment.

Downloaded files are available only to an administrator or the customer who owns the support ticket. Files that did not pass scanning cannot be downloaded.
