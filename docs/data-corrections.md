# Manual data corrections

Changes made directly in the database, outside the app. All data is synthetic.

## 28 November 2026: sensor mounting item

- **Record:** `extracted_items` `50e82aae-b434-4be9-9579-b88c846f3db0` (Prototype Integration Review)
- **What happened:** during review, the description was replaced with "Which Rahul?", the type was changed to open question, and the item was acknowledged. It should have been marked Needs clarification. The app has no undo for an approved item.
- **Change:** type set back to action; description restored from the stored AI original ("Look at the sensor mounting"); status set to Needs clarification with the note "Which Rahul?"; review time updated. The reviewer name was left unchanged.
- **Checked first:** no task or decision had been created from the item.
- **Not changed:** the source quote, the stored AI original, the owner (still unchosen) and the date (still empty).
- **Approved by:** Dev, on 28 November.
