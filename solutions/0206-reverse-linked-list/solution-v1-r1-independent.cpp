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
        if(head == nullptr)
            return head;
        ListNode dummy(0);
        dummy.next = head;
        ListNode* nextEle = head->next;
        head->next = nullptr;
        while(nextEle != nullptr){
            ListNode* temp = nextEle->next;
            nextEle->next = dummy.next;
            dummy.next = nextEle;
            nextEle = temp;
        }
        return dummy.next;
    }
};