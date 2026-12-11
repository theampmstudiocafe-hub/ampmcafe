package com.ampmcafe.pos.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;

/**
 * Salted SHA-256 PIN hashing for local SQLite staff authentication.
 */
public final class PinHasher {

    private static final SecureRandom RANDOM = new SecureRandom();

    private PinHasher() {}

    public static String hashPin(String pin) {
        if (pin == null || !pin.matches("\\d{4,8}")) {
            throw new IllegalArgumentException("PIN must be 4 to 8 digits");
        }
        byte[] saltBytes = new byte[16];
        RANDOM.nextBytes(saltBytes);
        String saltHex = toHex(saltBytes);
        String hashHex = sha256Hex(saltHex + ":" + pin);
        return saltHex + ":" + hashHex;
    }

    public static boolean verifyPin(String pin, String storedHash) {
        if (pin == null || storedHash == null || !storedHash.contains(":")) {
            return false;
        }
        String[] parts = storedHash.split(":", 2);
        if (parts.length != 2) return false;
        String computed = sha256Hex(parts[0] + ":" + pin);
        return MessageDigest.isEqual(
                computed.getBytes(StandardCharsets.US_ASCII),
                parts[1].getBytes(StandardCharsets.US_ASCII)
        );
    }

    private static String sha256Hex(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(value.getBytes(StandardCharsets.UTF_8));
            return toHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(Character.forDigit((b >> 4) & 0xF, 16));
            sb.append(Character.forDigit(b & 0xF, 16));
        }
        return sb.toString();
    }
}
