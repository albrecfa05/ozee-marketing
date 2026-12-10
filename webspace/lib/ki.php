<?php
// KI-Anbindung (optional). Ohne Schlüssel arbeitet die App mit ihren eingebauten Vorlagen –
// jede KI-Funktion bietet zusätzlich „Prompt für Claude kopieren“ fürs eigene Abo.
// Mit Claude-API-Schlüssel (console.anthropic.com) generiert sie direkt; Kosten pro Text: Bruchteile eines Cents.

function ki_aktiv(): bool { return trim((string)setting('anthropic_key')) !== ''; }

/** Künstler-DNA als Kontext für jeden Prompt. */
function ki_kontext(): string {
    $f = [
        'Künstlername' => setting('kuenstler', 'Ozee'),
        'Genre' => setting('dna_genre'), 'Sound & Stimmung' => setting('dna_vibe'),
        'Referenz-Artists' => setting('dna_referenzen'), 'Zielgruppe' => setting('dna_zielgruppe'),
        'Was mich besonders macht' => setting('dna_usp'), 'Themen, über die ich gern spreche' => setting('dna_themen'),
        'Tonfall' => setting('dna_ton'), 'Labels' => setting('dna_labels'),
    ];
    $z = [];
    foreach ($f as $k => $v) if (trim((string)$v) !== '') $z[] = "- $k: $v";
    return "Künstlerprofil:\n" . implode("\n", $z);
}

function ki_anfrage(string $prompt, int $maxTokens = 1800): string {
    if (!ki_aktiv()) throw new RuntimeException('Kein Claude-API-Schlüssel hinterlegt (Einstellungen → KI).');
    $modell = trim((string)setting('ki_modell')) ?: 'claude-haiku-5-5';
    $body = json_encode([
        'model' => $modell, 'max_tokens' => $maxTokens,
        'system' => "Du bist Marketing-Assistent für einen elektronischen Musiker. Antworte auf Deutsch (Captions dürfen Englisch sein, wenn der Künstler international postet). Konkret, umsetzbar, ohne Floskeln. Halte dich exakt an das gewünschte Ausgabeformat.\n\n" . ki_kontext(),
        'messages' => [['role' => 'user', 'content' => $prompt]],
    ], JSON_UNESCAPED_UNICODE);
    $r = http_json('https://api.anthropic.com/v1/messages', [
        'x-api-key: ' . trim((string)setting('anthropic_key')), 'anthropic-version: 2023-06-01', 'content-type: application/json',
    ], $body);
    $text = '';
    foreach ($r['content'] ?? [] as $c) if (($c['type'] ?? '') === 'text') $text .= $c['text'];
    if ($text === '') throw new RuntimeException('Die KI hat nichts zurückgegeben.');
    return $text;
}
