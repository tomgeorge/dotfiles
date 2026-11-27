function bwp --description 'Browse Bitwarden logins and copy usernames, passwords, and 2FA codes'
    switch (@bw@ status | @jq@ -r .status)
        case unauthenticated
            echo "bwp: not logged in; run 'bw login' first" >&2
            return 1
        case locked
            set -l session (@bw@ unlock --raw)
            or return
            # Global, not universal: a universal variable would write the
            # session key to disk.
            set -gx BW_SESSION $session
    end

    # The picker stays open so you can copy the username, password, and
    # 2FA code for one login in turn. Key bindings run in fish so they can
    # call __bwp_copy, whatever $SHELL is.
    @bw@ list items | @jq@ -r -f @itemsJq@ | @fzf@ \
        --ansi --delimiter \t --with-nth 2 --query "$argv" \
        --with-shell (status fish-path)' -c' \
        --layout reverse --height 80% --style full \
        --border-label ' Bitwarden ' --input-label ' Search ' \
        --header 'enter password · ctrl-u username · ctrl-o 2FA code · esc quit' \
        --preview 'string split \u001f -- {4}' \
        --preview-window right,35%,wrap \
        --bind 'enter:transform-footer(__bwp_copy password {1} {3})' \
        --bind 'ctrl-u:transform-footer(__bwp_copy username {1} {3})' \
        --bind 'ctrl-o:transform-footer(__bwp_copy totp {1} {3})'
    # Report a failed vault read; fzf's own exit is just esc (130).
    set -l piped $pipestatus
    test $piped[1] -eq 0; or return $piped[1]
end
