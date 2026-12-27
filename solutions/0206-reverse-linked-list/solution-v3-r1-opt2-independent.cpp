/**
 * Definition for singly-linked list.
 * struct ListNode {
 *     int val;
 *     ListNode *next;
 *     ListNode() : val(0), next(nullptr) {}
 *     ListNode(int x) : val(x), next(nullptr) {}
 *     ListNode(int x, ListNode *next) : val(x), next(next) {}
 * };
 */


class Solution {
public:
    ListNode* reverseList(ListNode* head) {
        if (head == nullptr) return nullptr;
        ListNode dummy(0, head);
        ListNode* tobeTail = head; // 它虽然现在是头，但会一直留在原地变成新尾巴

        while (tobeTail->next != nullptr) {
            ListNode* temp = tobeTail->next;
            tobeTail->next = temp->next;
            temp->next = dummy.next;
            dummy.next = temp;
        }
        return dummy.next;
    }
};
