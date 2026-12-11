DROP INDEX "files_folder";--> statement-breakpoint
CREATE UNIQUE INDEX "files_folder_name" ON "files" USING btree ("folder_id","name");