#requires -Version 5.1
function Protect-BackupDirectoryAcl {
    [CmdletBinding()]
    param([Parameter(Mandatory)][string]$Path)

    $resolvedPath = (Resolve-Path -LiteralPath $Path -ErrorAction Stop).Path
    $currentUserSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
    $systemSid = [System.Security.Principal.SecurityIdentifier]::new('S-1-5-18')
    $administratorsSid = [System.Security.Principal.SecurityIdentifier]::new('S-1-5-32-544')
    $allowedSids = @($currentUserSid.Value, $systemSid.Value, $administratorsSid.Value) | Select-Object -Unique

    $acl = Get-Acl -LiteralPath $resolvedPath -ErrorAction Stop
    $acl.SetAccessRuleProtection($true, $false)
    $acl.SetOwner($currentUserSid)
    $inheritance = [System.Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [System.Security.AccessControl.InheritanceFlags]::ObjectInherit
    $rights = [System.Security.AccessControl.FileSystemRights]::FullControl
    foreach ($sidValue in $allowedSids) {
        $sid = [System.Security.Principal.SecurityIdentifier]::new($sidValue)
        $rule = [System.Security.AccessControl.FileSystemAccessRule]::new($sid, $rights, $inheritance, [System.Security.AccessControl.PropagationFlags]::None, [System.Security.AccessControl.AccessControlType]::Allow)
        $acl.AddAccessRule($rule)
    }
    Set-Acl -LiteralPath $resolvedPath -AclObject $acl -ErrorAction Stop

    $verified = Get-Acl -LiteralPath $resolvedPath -ErrorAction Stop
    if (-not $verified.AreAccessRulesProtected) { throw 'Backup-ACL erbt weiterhin Rechte vom Elternordner.' }
    $actualSids = @($verified.Access | ForEach-Object { $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value } | Select-Object -Unique)
    $unexpected = @($actualSids | Where-Object { $_ -notin $allowedSids })
    $missing = @($allowedSids | Where-Object { $_ -notin $actualSids })
    if ($unexpected.Count -gt 0 -or $missing.Count -gt 0) {
        throw 'Backup-ACL stimmt nicht mit der erlaubten Nutzer-/System-/Administratorenliste ueberein.'
    }
}
