# Google Drive script for job folders and walkthrough photos

`Code.gs` is a Google Apps Script web app. The owner sets it up once in the Google account that owns the "Action Jobs" Drive folder. The app then calls it to:

1. find or make one job's folder inside "Action Jobs" (when a job is made, or a walkthrough is started)
2. save one shrunk photo into that job's "Walkthrough photos" folder

It holds no password and no key. It lets a caller in only if the app's own Firebase rules would: an office sign-in (it reads the settings document with the caller's sign-in token), or a walkthrough link that is switched on (it reads the link document with no sign-in, and takes the job from that document, never from the sender).

Nothing private is in this file. The folder id is a placeholder here, and the web address Google gives the deployed script is never put in this repo: the owner pastes it into Rates & settings, and it is kept with the app's settings in Firebase.

## Set up (once)

1. Signed in to the Google account that owns "Action Jobs", open script.google.com and make a new project.
2. Replace everything in `Code.gs` with this file's code. Put the id of the "Action Jobs" folder in `ACTION_JOBS_FOLDER_ID` (the last part of the folder's web address).
3. Deploy > New deployment > Web app. **Execute as: Me. Who has access: Anyone.** Approve the Drive permission when Google asks.
4. Copy the web app address (it ends in `/exec`). In the app, signed in as the owner: Rates & settings > Google Drive for job folders and photos > paste > Test > Save.

To change the script later: edit, then Deploy > Manage deployments > edit the same deployment > New version. The address stays the same.

## Limits written into the script

1.5 MB a photo (the app shrinks one to about 0.3 MB), JPEG only, 400 photos a job, 1,500 photos a day over all jobs. The script does not open, share or delete any file. The only thing it looks at is the names of the folders inside "Action Jobs".
