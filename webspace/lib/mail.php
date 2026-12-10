<?php
// E-Mails über PHP mail() (bei Hostinger: Absender muss ein bestehendes Postfach der Domain sein).

function mail_absender(): string {
    $f = trim((string)setting('mail_from'));
    if (!filter_var($f, FILTER_VALIDATE_EMAIL)) throw new RuntimeException('Absender-Adresse fehlt (Einstellungen → Newsletter), z. B. news@ozeemusic.com.');
    return $f;
}

function mail_senden(string $an, string $betreff, string $text, array $extraHeader = []): bool {
    $von = mail_absender();
    $name = setting('kuenstler', 'Ozee');
    $h = [
        'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit',
        'From: =?UTF-8?B?' . base64_encode($name) . "?= <$von>", "Reply-To: $von",
        ...$extraHeader,
    ];
    return @mail($an, '=?UTF-8?B?' . base64_encode($betreff) . '?=', wordwrap($text, 900, "\n", true), implode("\r\n", $h), '-f' . $von);
}

function fan_token(): string { return bin2hex(random_bytes(16)); }
function fan_ref_code(): string { return substr(strtr(base64_encode(random_bytes(9)), '+/=', 'xyz'), 0, 8); }

function fan_bestaetigungs_mail(array $fan): bool {
    $link = base_url() . '/fan.php?c=' . $fan['token'];
    $k = setting('kuenstler', 'Ozee');
    $text = "Hi" . ($fan['name'] ? ' ' . $fan['name'] : '') . ",\n\nbitte bestätige kurz, dass du Neuigkeiten von $k bekommen willst:\n\n$link\n\n"
          . "Wenn du dich nicht eingetragen hast, ignorier diese Mail einfach – dann passiert nichts.\n\n$k";
    return mail_senden($fan['email'], "Bitte bestätigen: News von $k", $text);
}

function abmelde_link(array $fan): string { return base_url() . '/fan.php?u=' . $fan['token']; }
