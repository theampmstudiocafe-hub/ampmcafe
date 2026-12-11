package com.ampmcafe.pos.hub;

import android.content.res.AssetManager;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Lightweight embedded HTTP/1.1 server for the Counter Tablet Hub Service.
 * Zero external dependencies; serves static UI assets from APK and /api/* JSON endpoints.
 */
public final class LocalHttpServer {

    private static final int MAX_BODY_BYTES = 25 * 1024 * 1024; // 25 MB (supports SQLite backup restore)

    public static final class HttpRequest {
        public final String method;
        public final String path;
        public final Map<String, String> query;
        public final Map<String, String> headers;
        public final String body;

        public HttpRequest(String method, String path, Map<String, String> query,
                           Map<String, String> headers, String body) {
            this.method = method;
            this.path = path;
            this.query = query;
            this.headers = headers;
            this.body = body;
        }

        public String header(String name) {
            return headers.get(name.toLowerCase(Locale.US));
        }
    }

    public static final class HttpResponse {
        public final int status;
        public final String statusText;
        public final String contentType;
        public final byte[] body;
        public final String contentDisposition;

        public HttpResponse(int status, String statusText, String contentType, byte[] body) {
            this(status, statusText, contentType, body, null);
        }

        public HttpResponse(int status, String statusText, String contentType, byte[] body, String contentDisposition) {
            this.status = status;
            this.statusText = statusText;
            this.contentType = contentType;
            this.body = body == null ? new byte[0] : body;
            this.contentDisposition = contentDisposition;
        }

        public static HttpResponse json(int status, String jsonBody) {
            return new HttpResponse(
                    status,
                    statusPhrase(status),
                    "application/json; charset=utf-8",
                    jsonBody.getBytes(StandardCharsets.UTF_8)
            );
        }

        public static HttpResponse text(int status, String textBody) {
            return new HttpResponse(
                    status,
                    statusPhrase(status),
                    "text/plain; charset=utf-8",
                    textBody.getBytes(StandardCharsets.UTF_8)
            );
        }

        public static HttpResponse bytes(int status, String contentType, byte[] data) {
            return new HttpResponse(status, statusPhrase(status), contentType, data);
        }

        public static HttpResponse attachment(String filename, String contentType, byte[] data) {
            return new HttpResponse(
                    200,
                    "OK",
                    contentType,
                    data,
                    "attachment; filename=\"" + filename.replace("\"", "") + "\""
            );
        }

        private static String statusPhrase(int code) {
            switch (code) {
                case 200: return "OK";
                case 201: return "Created";
                case 204: return "No Content";
                case 400: return "Bad Request";
                case 401: return "Unauthorized";
                case 403: return "Forbidden";
                case 404: return "Not Found";
                case 405: return "Method Not Allowed";
                case 409: return "Conflict";
                default: return "Internal Server Error";
            }
        }
    }

    public interface ApiHandler {
        HttpResponse handle(HttpRequest request);
    }

    private final int port;
    private final AssetManager assetManager;
    private final ApiHandler apiHandler;
    private final AtomicBoolean running = new AtomicBoolean(false);
    private ServerSocket serverSocket;
    private ExecutorService pool;
    private Thread acceptThread;

    public LocalHttpServer(int port, AssetManager assetManager, ApiHandler apiHandler) {
        this.port = port;
        this.assetManager = assetManager;
        this.apiHandler = apiHandler;
    }

    public synchronized void start() throws IOException {
        if (running.get()) return;
        serverSocket = new ServerSocket();
        serverSocket.setReuseAddress(true);
        serverSocket.bind(new InetSocketAddress("0.0.0.0", port));
        running.set(true);
        pool = Executors.newCachedThreadPool();
        acceptThread = new Thread(this::acceptLoop, "PosHubAccept");
        acceptThread.setDaemon(true);
        acceptThread.start();
    }

    public synchronized void stop() {
        running.set(false);
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (IOException ignored) {}
            serverSocket = null;
        }
        if (pool != null) {
            pool.shutdownNow();
            pool = null;
        }
    }

    public boolean isRunning() {
        return running.get() && serverSocket != null && !serverSocket.isClosed();
    }

    private void acceptLoop() {
        while (running.get()) {
            try {
                Socket client = serverSocket.accept();
                if (pool != null && !pool.isShutdown()) {
                    pool.execute(() -> handleClient(client));
                } else {
                    client.close();
                }
            } catch (IOException e) {
                if (!running.get()) break;
            }
        }
    }

    private void handleClient(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(15000);
            BufferedInputStream in = new BufferedInputStream(s.getInputStream());
            OutputStream out = s.getOutputStream();

            HttpRequest req = parseRequest(in);
            if (req == null) return;

            HttpResponse resp;
            if ("OPTIONS".equalsIgnoreCase(req.method)) {
                resp = new HttpResponse(204, "No Content", "text/plain; charset=utf-8", new byte[0]);
            } else if (req.path.startsWith("/api/")) {
                resp = apiHandler.handle(req);
            } else {
                resp = serveStaticAsset(req.path);
            }
            writeResponse(out, resp);
        } catch (Exception ignored) {
            // Connection closed or malformed request
        }
    }

    private HttpRequest parseRequest(BufferedInputStream in) throws IOException {
        String requestLine = readLine(in);
        if (requestLine == null || requestLine.isEmpty()) return null;

        String[] parts = requestLine.split(" ");
        if (parts.length < 2) return null;

        String method = parts[0].trim().toUpperCase(Locale.US);
        String rawTarget = parts[1].trim();
        String path = rawTarget;
        Map<String, String> query = new HashMap<>();
        int qIdx = rawTarget.indexOf('?');
        if (qIdx >= 0) {
            path = rawTarget.substring(0, qIdx);
            String qs = rawTarget.substring(qIdx + 1);
            for (String pair : qs.split("&")) {
                if (pair.isEmpty()) continue;
                int eq = pair.indexOf('=');
                if (eq > 0) {
                    String k = URLDecoder.decode(pair.substring(0, eq), "UTF-8");
                    String v = URLDecoder.decode(pair.substring(eq + 1), "UTF-8");
                    query.put(k, v);
                } else {
                    query.put(URLDecoder.decode(pair, "UTF-8"), "");
                }
            }
        }

        Map<String, String> headers = new HashMap<>();
        String line;
        while ((line = readLine(in)) != null && !line.isEmpty()) {
            int colon = line.indexOf(':');
            if (colon > 0) {
                String name = line.substring(0, colon).trim().toLowerCase(Locale.US);
                String val = line.substring(colon + 1).trim();
                headers.put(name, val);
            }
        }

        String body = "";
        String clHeader = headers.get("content-length");
        if (clHeader != null) {
            int contentLength = 0;
            try {
                contentLength = Integer.parseInt(clHeader);
            } catch (NumberFormatException ignored) {}
            if (contentLength > 0 && contentLength <= MAX_BODY_BYTES) {
                byte[] buf = new byte[contentLength];
                int read = 0;
                while (read < contentLength) {
                    int n = in.read(buf, read, contentLength - read);
                    if (n < 0) break;
                    read += n;
                }
                body = new String(buf, 0, read, StandardCharsets.UTF_8);
            }
        }

        return new HttpRequest(method, path, query, headers, body);
    }

    private String readLine(BufferedInputStream in) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream(128);
        int prev = -1;
        int cur;
        while ((cur = in.read()) != -1) {
            if (cur == '\n') {
                byte[] data = baos.toByteArray();
                int len = (prev == '\r' && data.length > 0) ? data.length - 1 : data.length;
                return new String(data, 0, len, StandardCharsets.UTF_8);
            }
            baos.write(cur);
            prev = cur;
            if (baos.size() > 16384) {
                throw new IOException("Header line too long");
            }
        }
        return baos.size() == 0 ? null : new String(baos.toByteArray(), StandardCharsets.UTF_8);
    }

    private HttpResponse serveStaticAsset(String path) {
        String clean;
        if (path == null || path.equals("/") || path.isEmpty()) {
            clean = "/index.html";
        } else if (path.equals("/kds") || path.equals("/kds/")) {
            clean = "/kds.html";
        } else {
            clean = path;
        }
        if (clean.contains("..")) {
            return HttpResponse.text(403, "Forbidden");
        }
        if (clean.startsWith("/")) {
            clean = clean.substring(1);
        }
        String assetPath = "www/" + clean;
        try (InputStream is = assetManager.open(assetPath)) {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) > 0) {
                baos.write(buf, 0, n);
            }
            return HttpResponse.bytes(200, guessMimeType(clean), baos.toByteArray());
        } catch (IOException e) {
            return HttpResponse.text(404, "Not Found: " + clean);
        }
    }

    private String guessMimeType(String filename) {
        String lower = filename.toLowerCase(Locale.US);
        if (lower.endsWith(".html")) return "text/html; charset=utf-8";
        if (lower.endsWith(".css")) return "text/css; charset=utf-8";
        if (lower.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (lower.endsWith(".json")) return "application/json; charset=utf-8";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }

    private void writeResponse(OutputStream out, HttpResponse resp) throws IOException {
        StringBuilder sb = new StringBuilder();
        sb.append("HTTP/1.1 ").append(resp.status).append(' ').append(resp.statusText).append("\r\n");
        sb.append("Content-Type: ").append(resp.contentType).append("\r\n");
        sb.append("Content-Length: ").append(resp.body.length).append("\r\n");
        if (resp.contentDisposition != null && !resp.contentDisposition.isEmpty()) {
            sb.append("Content-Disposition: ").append(resp.contentDisposition).append("\r\n");
        }
        sb.append("Cache-Control: no-store, no-cache, must-revalidate\r\n");
        sb.append("Access-Control-Allow-Origin: *\r\n");
        sb.append("Access-Control-Allow-Headers: Content-Type, X-POS-Token\r\n");
        sb.append("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS\r\n");
        sb.append("Connection: close\r\n\r\n");
        out.write(sb.toString().getBytes(StandardCharsets.US_ASCII));
        if (resp.body.length > 0) {
            out.write(resp.body);
        }
        out.flush();
    }
}
