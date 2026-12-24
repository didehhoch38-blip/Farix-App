# Installer Farix

## Ce qu'il faut

- Windows 10 ou 11, en 64 bits
- .NET Framework 4.8, déjà présent sur Windows 11 et sur les versions récentes de Windows 10
- Microsoft Office ou LibreOffice, seulement pour Word en PDF et PowerPoint en PDF

## Télécharger

1. Ouvrez la [dernière version](https://github.com/didehhoch38-blip/Farix-App/releases/latest).
2. Sous « Assets », cliquez sur `Farix.exe`.
3. Rangez le fichier où vous voulez, par exemple sur le Bureau.

Il n'y a rien à installer. Double-cliquez sur `Farix.exe` pour l'ouvrir.

## Windows affiche un avertissement

Farix n'a pas de certificat de signature. Windows peut donc afficher « Windows a protégé votre ordinateur » ou « éditeur inconnu ».

Avant d'aller plus loin, vérifiez que le fichier vient bien de cette page. Dans PowerShell, depuis le dossier du fichier :

```powershell
Get-FileHash .\Farix.exe
```

Le résultat doit être le même que l'empreinte SHA-256 écrite dans la version que vous avez téléchargée. Si c'est le cas, cliquez sur « Informations complémentaires », puis « Exécuter quand même ».

Si l'empreinte est différente, supprimez le fichier.

## Sur un ordinateur de travail

Demandez d'abord l'accord de votre service informatique. Si l'antivirus ou une règle de l'entreprise bloque Farix, ne désactivez rien : c'est à eux de l'autoriser.

## Mac, Linux, Android et iPhone

Ouvrez **[Farix dans votre navigateur](https://didehhoch38-blip.github.io/Farix-App/app/)**. Vous pouvez l'utiliser tout de suite, ou l'installer pour l'avoir avec vos autres applications :

- **Android, Linux, et Mac avec Chrome ou Edge** : touchez « Installer Farix sur cet appareil ».
- **iPhone et iPad** : dans Safari, touchez Partager, puis « Sur l'écran d'accueil ».
- **Mac avec Safari** : menu Fichier, puis « Ajouter au Dock ».

Vos fichiers ne sont pas envoyés : tout se passe sur l'appareil. Après la première ouverture, Farix marche sans internet et se met à jour tout seul.

Installez Farix **avant** d'acheter une clé, puis prenez le code dans l'application installée : la clé est liée à cet appareil et à ce navigateur. Effacer les données du navigateur efface aussi la clé et change le code.

Word en PDF, PowerPoint en PDF et la lecture des pages scannées existent seulement sur Windows. Un PDF de plusieurs centaines de pages peut être trop lourd pour un téléphone.

## Mettre à jour

Téléchargez la nouvelle version et remplacez l'ancien `Farix.exe`. Farix ne se met pas à jour tout seul. Votre clé Farix Pro est gardée.

## Supprimer

Supprimez `Farix.exe`. Si vous aviez activé Farix Pro, votre clé reste dans le dossier `%APPDATA%\Farix`, que vous pouvez supprimer aussi.
