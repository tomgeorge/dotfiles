# Run by bwp's key bindings. Copies one field of a login and prints a
# status line, which fzf shows as its footer.
function __bwp_copy --argument-names field id name
    set -l label $field
    test $field = totp; and set label '2FA code'

    # Check before copying so a failed lookup doesn't wipe the clipboard.
    # printf is a builtin, so the secret never lands on an external argv.
    set -l value (@bw@ get $field $id 2>/dev/null | string collect)
    or begin
        printf '\e[31m✗ No %s for %s\e[0m\n' $label $name
        return
    end

    # fzf reads stdout for the footer, so send the clipboard's OSC 52
    # sequence (how copying works over SSH) straight to the terminal.
    printf '%s' $value | fish_clipboard_copy >/dev/tty 2>/dev/null
    printf '\e[32m✓ Copied %s for %s\e[0m\n' $label $name
end
